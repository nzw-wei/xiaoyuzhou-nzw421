/* ================================================================
 * ni_api.controller.js —— 主业务控制器
 * 姓名：倪紫微 | 学号：24002120421 |
 * 时间：2026-12-06 | 大模型：Kimi-K3.1-Pro
 *
 * 负责播客、单集、账号、订阅、AI 摘要与后台管理业务；
 * 路由由 routes/ni_api.routes.js 定义，数据连接由 models/ni_db.js 提供。
 * ================================================================ */

'use strict';

const ni_Fs = require('node:fs');
const ni_Path = require('node:path');
const ni_Crypto = require('node:crypto');
const { niLoadFont: ni_LoadFont } = require('../ttf-glyph.js');
const { niDb: ni_Db } = require('../models/ni_db.js');

const ni_Root = ni_Path.resolve(__dirname, '..', '..');

/* ================================================================
 * 一、通用工具
 * ================================================================ */

/* 统一响应格式：{ code, message, data } */
const ni_CODE_OK = 0;
const ni_CODE_FAIL = 1;
const ni_CODE_CAPTCHA = 2;          /* 图形验证码错误 / 失效 */
const ni_CODE_NOT_FOUND = 404;

function ni_SendJson(ni_Res, ni_HttpStatus, ni_Code, ni_Message, ni_Data) {
  return ni_Res.status(ni_HttpStatus).set('Cache-Control', 'no-store').json({
    code: ni_Code,
    message: ni_Message,
    data: ni_Data === undefined ? null : ni_Data
  });
}

function ni_Ok(ni_Res, ni_Data) {
  ni_SendJson(ni_Res, 200, ni_CODE_OK, 'ok', ni_Data);
}

function ni_Fail(ni_Res, ni_Message, ni_HttpStatus, ni_Code) {
  ni_SendJson(ni_Res, ni_HttpStatus || 200, ni_Code || ni_CODE_FAIL, ni_Message, null);
}

function ni_NotFound(ni_Res, ni_Message) {
  ni_SendJson(ni_Res, 404, ni_CODE_NOT_FOUND, ni_Message || '资源不存在', null);
}

/* JSON 请求体由 app.js 中的 express.json() 统一解析。 */
function ni_ReadBody(ni_Req) {
  return Promise.resolve(ni_Req.body || {});
}

function ni_Now() {
  return new Date().toISOString().slice(0, 19);
}

/* ================================================================
 * 二、图形验证码（服务端生成 + 服务端校验）
 * ----------------------------------------------------------------
 * 设计要点：
 *   1. 验证码答案只存在服务端内存，前端拿到的只有 captchaId + SVG 图片；
 *   2. 图片里的字符以 <path> 轮廓绘制（不用 <text>），base64 解码也读不出
 *      明文，防止「解码即得答案」；
 *   3. 一次一用：校验通过或校验失败都立即从 Map 中删除，防止暴力重放；
 *   4. 5 分钟过期，过期后需重新获取；
 *   5. 校验忽略大小写，避免用户因大小写被判错。
 * ================================================================ */

/* 字符集：剔除易混淆的 O/0/I/1/L，降低辨认难度 */
const ni_CAPTCHA_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ni_CAPTCHA_TTL = 1000 * 60 * 5; /* 5 分钟 */
const ni_CAPTCHA_MAX = 500;           /* 内存中最多保留条数，防内存膨胀 */

const ni_CaptchaStore = new Map();

/* 清理过期验证码（每次生成时顺带执行） */
function ni_CaptchaClean() {
  const ni_NowTs = Date.now();
  ni_CaptchaStore.forEach(function (ni_Item, ni_Key) {
    if (ni_Item.expireAt < ni_NowTs) ni_CaptchaStore.delete(ni_Key);
  });
  /* 超出上限时删掉最早的几条 */
  if (ni_CaptchaStore.size > ni_CAPTCHA_MAX) {
    const ni_Keys = Array.from(ni_CaptchaStore.keys());
    for (let ni_I = 0; ni_I < ni_Keys.length - ni_CAPTCHA_MAX; ni_I++) {
      ni_CaptchaStore.delete(ni_Keys[ni_I]);
    }
  }
}

/* 生成 4 位验证码文本 */
function ni_CaptchaCode() {
  let ni_Code = '';
  for (let ni_Index = 0; ni_Index < 4; ni_Index++) {
    ni_Code += ni_CAPTCHA_CHARS.charAt(Math.floor(Math.random() * ni_CAPTCHA_CHARS.length));
  }
  return ni_Code;
}

/* 把验证码画成 SVG 图片（本地自绘，无外部字体/图片依赖）
 * 关键：字符以 <path> 轮廓输出而非 <text>，否则前端 base64 解码后
 * 直接就能读到明文答案，验证码形同虚设。 */
function ni_CaptchaSvg(ni_Code) {
  const ni_Width = 120;
  const ni_Height = 44;
  let ni_Svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + ni_Width +
    '" height="' + ni_Height + '" viewBox="0 0 ' + ni_Width + ' ' + ni_Height + '">';

  /* 底色 */
  ni_Svg += '<rect width="' + ni_Width + '" height="' + ni_Height + '" fill="#f3f4f6"/>';

  /* 干扰线 3 条 */
  for (let ni_L = 0; ni_L < 3; ni_L++) {
    const ni_X1 = Math.floor(Math.random() * ni_Width);
    const ni_Y1 = Math.floor(Math.random() * ni_Height);
    const ni_X2 = Math.floor(Math.random() * ni_Width);
    const ni_Y2 = Math.floor(Math.random() * ni_Height);
    const ni_Color = ['#c7cbd4', '#d6b8b3', '#b8c6d6'][ni_L];
    ni_Svg += '<line x1="' + ni_X1 + '" y1="' + ni_Y1 + '" x2="' + ni_X2 + '" y2="' + ni_Y2 +
      '" stroke="' + ni_Color + '" stroke-width="1"/>';
  }

  /* 干扰点 24 个 */
  for (let ni_D = 0; ni_D < 24; ni_D++) {
    const ni_Cx = Math.floor(Math.random() * ni_Width);
    const ni_Cy = Math.floor(Math.random() * ni_Height);
    ni_Svg += '<circle cx="' + ni_Cx + '" cy="' + ni_Cy + '" r="1" fill="#aab0bb"/>';
  }

  /* 字符：取字体轮廓，按字号缩放后平移到指定位置，再加随机旋转 */
  const ni_Font = ni_CaptchaFont();
  if (!ni_Font) {
    /* 字体不可用时的兜底：仍然输出字符（仅保证功能可用） */
    for (let ni_Index = 0; ni_Index < ni_Code.length; ni_Index++) {
      ni_Svg += '<text x="' + (16 + ni_Index * 26) + '" y="30" font-size="24" ' +
        'font-family="monospace" fill="#2f3542">' + ni_Code.charAt(ni_Index) + '</text>';
    }
    ni_Svg += '</svg>';
    return ni_Svg;
  }

  const ni_Colors = ['#ff5b4a', '#2f3542', '#3a8ee6', '#37b26c'];
  const ni_ScaleBase = 26 / ni_Font.unitsPerEm; /* 目标字号约 26px */
  let ni_PenX = 12;

  for (let ni_Index = 0; ni_Index < ni_Code.length; ni_Index++) {
    const ni_Glyph = ni_Font.glyphForChar(ni_Code.charAt(ni_Index));
    const ni_Scale = ni_ScaleBase * (0.94 + Math.random() * 0.12);

    /* 字形基线在 y=0，字形向上延伸；这里把基线放到 32 附近，上下微抖 */
    const ni_BaseY = 32 + (Math.random() * 5 - 2.5);
    const ni_Rotate = (Math.random() * 24 - 12).toFixed(1);
    const ni_Cx = ni_PenX + (ni_Glyph.advance * ni_Scale) / 2;

    ni_Svg += '<g transform="translate(' + ni_PenX.toFixed(1) + ',' + ni_BaseY.toFixed(1) +
      ') rotate(' + ni_Rotate + ',' + ni_Cx.toFixed(1) + ',0) scale(' +
      ni_Scale.toFixed(5) + ',' + (-ni_Scale).toFixed(5) + ')">' +
      '<path d="' + ni_Glyph.path + '" fill="' + ni_Colors[ni_Index % ni_Colors.length] + '"/>' +
      '</g>';

    ni_PenX += ni_Glyph.advance * ni_Scale + 3;
  }

  ni_Svg += '</svg>';
  return ni_Svg;
}

/* 懒加载字体：只在第一次生成验证码时读一次磁盘 */
let ni_CaptchaFontCache;
function ni_CaptchaFont() {
  if (ni_CaptchaFontCache !== undefined) return ni_CaptchaFontCache;

  const ni_Candidates = [
    'C:/Windows/Fonts/arialbd.ttf',
    'C:/Windows/Fonts/arial.ttf',
    '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
  ];

  for (let ni_I = 0; ni_I < ni_Candidates.length; ni_I++) {
    try {
      ni_CaptchaFontCache = ni_LoadFont(ni_Candidates[ni_I]);
      return ni_CaptchaFontCache;
    } catch (ni_e) {
      /* 换下一个候选字体 */
    }
  }
  ni_CaptchaFontCache = null;
  return null;
}

/* 生成一个验证码并登记到内存 */
function ni_CaptchaCreate() {
  ni_CaptchaClean();
  const ni_Code = ni_CaptchaCode();
  const ni_Id = ni_Crypto.randomBytes(12).toString('hex');
  ni_CaptchaStore.set(ni_Id, { code: ni_Code.toUpperCase(), expireAt: Date.now() + ni_CAPTCHA_TTL });
  return { captchaId: ni_Id, code: ni_Code };
}

/* 校验验证码：无论成功失败都立即作废，防止重复使用 */
function ni_CaptchaVerify(ni_Id, ni_Input) {
  const ni_Key = String(ni_Id || '').trim();
  if (!ni_Key) return { ok: false, reason: 'missing' };

  const ni_Item = ni_CaptchaStore.get(ni_Key);
  if (!ni_Item) return { ok: false, reason: 'expired' };

  /* 一次性：取出即删 */
  ni_CaptchaStore.delete(ni_Key);

  if (ni_Item.expireAt < Date.now()) return { ok: false, reason: 'expired' };

  const ni_Value = String(ni_Input || '').trim().toUpperCase();
  if (!ni_Value || ni_Value !== ni_Item.code) return { ok: false, reason: 'wrong' };

  return { ok: true };
}

/* ================================================================
 * 二、密码与 token
 * ================================================================ */

/* 密码哈希：scrypt 加盐，存储格式 scrypt$salt$hash */
function ni_HashPassword(ni_Plain) {
  const ni_Salt = ni_Crypto.randomBytes(16).toString('hex');
  const ni_Hash = ni_Crypto.scryptSync(String(ni_Plain), ni_Salt, 32).toString('hex');
  return 'scrypt$' + ni_Salt + '$' + ni_Hash;
}

function ni_VerifyPassword(ni_Plain, ni_Stored) {
  const ni_Parts = String(ni_Stored || '').split('$');
  if (ni_Parts.length !== 3 || ni_Parts[0] !== 'scrypt') return false;
  const ni_Expected = ni_Crypto.scryptSync(String(ni_Plain), ni_Parts[1], 32).toString('hex');
  const ni_A = Buffer.from(ni_Expected, 'hex');
  const ni_B = Buffer.from(ni_Parts[2], 'hex');
  if (ni_A.length !== ni_B.length) return false;
  return ni_Crypto.timingSafeEqual(ni_A, ni_B);
}

/* token：内存 Map 保存，服务重启后失效（本项目够用） */
const ni_TokenStore = new Map();
const ni_TOKEN_TTL = 1000 * 60 * 60 * 8; /* 8 小时 */

function ni_CreateToken(ni_User) {
  const ni_Token = ni_Crypto.randomBytes(24).toString('hex');
  ni_TokenStore.set(ni_Token, {
    userId: ni_User.ni_user_id,
    username: ni_User.ni_username,
    nickname: ni_User.ni_nickname,
    role: ni_User.ni_role,
    expireAt: Date.now() + ni_TOKEN_TTL
  });
  return ni_Token;
}

/* 解析 token：请求头 Authorization: Bearer xxx */
function ni_GetTokenUser(ni_Req) {
  const ni_Header = ni_Req.headers['authorization'] || '';
  const ni_Match = /^Bearer\s+(.+)$/i.exec(ni_Header);
  if (!ni_Match) return null;
  const ni_Session = ni_TokenStore.get(ni_Match[1]);
  if (!ni_Session) return null;
  if (ni_Session.expireAt < Date.now()) {
    ni_TokenStore.delete(ni_Match[1]);
    return null;
  }
  return ni_Session;
}

/* ================================================================
 * 三、数据转换（数据库行 → 前端使用的字段名）
 * ================================================================ */

function ni_MapPodcast(ni_Row, ni_CategoryIds) {
  return {
    id: ni_Row.ni_podcast_id,
    name: ni_Row.ni_podcast_name,
    cover: ni_Row.ni_cover,
    description: ni_Row.ni_description,
    host: ni_Row.ni_host,
    subscriberCount: ni_Row.ni_subscriber_cnt,
    episodeCount: ni_Row.ni_episode_count,
    updateFrequency: ni_Row.ni_update_frequency,
    categoryIds: ni_CategoryIds || []
  };
}

function ni_MapEpisode(ni_Row) {
  let ni_Chapters = [];
  try {
    ni_Chapters = JSON.parse(ni_Row.ni_chapters || '[]');
  } catch (ni_e) {
    ni_Chapters = [];
  }
  return {
    id: ni_Row.ni_episode_id,
    title: ni_Row.ni_title,
    podcastId: ni_Row.ni_podcast_id,
    podcastName: ni_Row.ni_podcast_name,
    podcastCover: ni_Row.ni_cover,
    cover: ni_Row.ni_cover,
    author: ni_Row.ni_author,
    duration: ni_Row.ni_duration,
    playCount: ni_Row.ni_play_count,
    commentCount: ni_Row.ni_comment_count,
    likeCount: ni_Row.ni_like_count,
    publishTime: ni_Row.ni_publish_time,
    description: ni_Row.ni_description,
    chapters: ni_Chapters,
    status: ni_Row.ni_status,
    aiSummary: ni_Row.ni_ai_summary || ''
  };
}

function ni_MapComment(ni_Row) {
  return {
    id: ni_Row.ni_comment_id,
    userName: ni_Row.ni_user_name,
    avatar: ni_Row.ni_avatar,
    content: ni_Row.ni_content,
    likeCount: ni_Row.ni_like_count,
    createTime: ni_Row.ni_created_at
  };
}

function ni_MapUser(ni_Row) {
  return {
    userId: ni_Row.ni_username,
    id: ni_Row.ni_user_id,
    nickname: ni_Row.ni_nickname,
    avatar: ni_Row.ni_avatar,
    signature: ni_Row.ni_signature,
    email: ni_Row.ni_email,
    phone: ni_Row.ni_phone,
    role: ni_Row.ni_role,
    listenCount: ni_Row.ni_listen_count,
    favoriteCount: ni_Row.ni_favorite_cnt,
    followCount: ni_Row.ni_follow_count,
    joinedTime: ni_Row.ni_created_at
  };
}

/* 取播客的分类 id 列表（批量，避免 N+1） */
function ni_PodcastCategoryMap() {
  const ni_Rows = ni_Db.prepare('SELECT ni_podcast_id, ni_category_id FROM ni_podcast_category').all();
  const ni_Map = new Map();
  ni_Rows.forEach(function (ni_Row) {
    if (!ni_Map.has(ni_Row.ni_podcast_id)) ni_Map.set(ni_Row.ni_podcast_id, []);
    ni_Map.get(ni_Row.ni_podcast_id).push(ni_Row.ni_category_id);
  });
  return ni_Map;
}

/* 通用分页参数 */
function ni_Paging(ni_Query) {
  const ni_Page = Math.max(1, parseInt(ni_Query.get('page') || '1', 10) || 1);
  const ni_Size = Math.min(100, Math.max(1, parseInt(ni_Query.get('size') || '10', 10) || 10));
  return { page: ni_Page, size: ni_Size, offset: (ni_Page - 1) * ni_Size };
}

/* ================================================================
 * 四、业务接口实现
 * ================================================================ */

/* ---------- 4.1 播客列表 ---------- */
function ni_HandlePodcastList(ni_Res, ni_Query) {
  const ni_P = ni_Paging(ni_Query);
  const ni_Kw = (ni_Query.get('kw') || '').trim();
  const ni_Cat = (ni_Query.get('category') || '').trim();

  let ni_Where = 'WHERE 1=1';
  const ni_Params = [];

  if (ni_Kw) {
    ni_Where += ' AND (p.ni_podcast_name LIKE ? OR p.ni_description LIKE ? OR p.ni_host LIKE ?)';
    const ni_Like = '%' + ni_Kw + '%';
    ni_Params.push(ni_Like, ni_Like, ni_Like);
  }
  if (ni_Cat && ni_Cat !== 'all') {
    ni_Where += ' AND EXISTS (SELECT 1 FROM ni_podcast_category pc WHERE pc.ni_podcast_id = p.ni_podcast_id AND pc.ni_category_id = ?)';
    ni_Params.push(ni_Cat);
  }

  const ni_TotalRow = ni_Db
    .prepare('SELECT COUNT(*) AS ni_c FROM ni_podcast p ' + ni_Where)
    .get(...ni_Params);
  const ni_Rows = ni_Db
    .prepare('SELECT p.* FROM ni_podcast p ' + ni_Where + ' ORDER BY p.ni_subscriber_cnt DESC LIMIT ? OFFSET ?')
    .all(...ni_Params, ni_P.size, ni_P.offset);

  const ni_CatMap = ni_PodcastCategoryMap();
  ni_Ok(ni_Res, {
    total: ni_TotalRow.ni_c,
    page: ni_P.page,
    size: ni_P.size,
    list: ni_Rows.map(function (ni_Row) {
      return ni_MapPodcast(ni_Row, ni_CatMap.get(ni_Row.ni_podcast_id));
    })
  });
}

/* ---------- 4.2 播客详情 ---------- */
function ni_HandlePodcastDetail(ni_Res, ni_Id) {
  const ni_Row = ni_Db.prepare('SELECT * FROM ni_podcast WHERE ni_podcast_id = ?').get(ni_Id);
  if (!ni_Row) return ni_NotFound(ni_Res, '未找到该播客');

  const ni_Cats = ni_Db
    .prepare('SELECT ni_category_id FROM ni_podcast_category WHERE ni_podcast_id = ?')
    .all(ni_Id)
    .map(function (ni_R) { return ni_R.ni_category_id; });

  const ni_EpisodeRows = ni_Db
    .prepare('SELECT * FROM ni_episode WHERE ni_podcast_id = ? AND ni_status = \'pass\' ORDER BY ni_publish_time DESC LIMIT 20')
    .all(ni_Id);

  ni_Ok(ni_Res, {
    podcast: ni_MapPodcast(ni_Row, ni_Cats),
    episodes: ni_EpisodeRows.map(ni_MapEpisode)
  });
}

/* ---------- 4.3 单集列表 ---------- */
function ni_HandleEpisodeList(ni_Res, ni_Query, ni_OnlyPass) {
  const ni_P = ni_Paging(ni_Query);
  const ni_Kw = (ni_Query.get('kw') || '').trim();
  const ni_Cat = (ni_Query.get('category') || '').trim();
  const ni_PodcastId = (ni_Query.get('podcastId') || '').trim();

  let ni_Where = 'WHERE 1=1';
  const ni_Params = [];

  if (ni_OnlyPass) {
    ni_Where += ' AND e.ni_status = \'pass\'';
  }
  if (ni_Kw) {
    ni_Where += ' AND (e.ni_title LIKE ? OR e.ni_description LIKE ? OR e.ni_podcast_name LIKE ?)';
    const ni_Like = '%' + ni_Kw + '%';
    ni_Params.push(ni_Like, ni_Like, ni_Like);
  }
  if (ni_PodcastId) {
    ni_Where += ' AND e.ni_podcast_id = ?';
    ni_Params.push(ni_PodcastId);
  }
  if (ni_Cat && ni_Cat !== 'all') {
    ni_Where += ' AND EXISTS (SELECT 1 FROM ni_podcast_category pc WHERE pc.ni_podcast_id = e.ni_podcast_id AND pc.ni_category_id = ?)';
    ni_Params.push(ni_Cat);
  }

  const ni_TotalRow = ni_Db.prepare('SELECT COUNT(*) AS ni_c FROM ni_episode e ' + ni_Where).get(...ni_Params);
  const ni_Rows = ni_Db
    .prepare('SELECT e.* FROM ni_episode e ' + ni_Where + ' ORDER BY e.ni_publish_time DESC LIMIT ? OFFSET ?')
    .all(...ni_Params, ni_P.size, ni_P.offset);

  ni_Ok(ni_Res, {
    total: ni_TotalRow.ni_c,
    page: ni_P.page,
    size: ni_P.size,
    list: ni_Rows.map(ni_MapEpisode)
  });
}

/* ---------- 4.4 单集详情（含评论） ---------- */
function ni_HandleEpisodeDetail(ni_Res, ni_Id) {
  const ni_Row = ni_Db.prepare('SELECT * FROM ni_episode WHERE ni_episode_id = ?').get(ni_Id);
  if (!ni_Row) return ni_NotFound(ni_Res, '未找到该单集');

  const ni_CommentRows = ni_Db
    .prepare('SELECT * FROM ni_comment WHERE ni_episode_id = ? AND ni_status = 1 ORDER BY ni_like_count DESC')
    .all(ni_Id);

  const ni_Data = ni_MapEpisode(ni_Row);
  ni_Data.comments = ni_CommentRows.map(ni_MapComment);
  ni_Ok(ni_Res, ni_Data);
}

/* ---------- 4.5 全局搜索 ---------- */
function ni_HandleSearch(ni_Res, ni_Query) {
  const ni_Kw = (ni_Query.get('kw') || '').trim();
  const ni_P = ni_Paging(ni_Query);

  if (!ni_Kw) {
    return ni_Ok(ni_Res, { keyword: '', total: 0, podcasts: [], episodes: [], podcastTotal: 0, episodeTotal: 0 });
  }

  const ni_Like = '%' + ni_Kw + '%';

  const ni_PodTotal = ni_Db
    .prepare('SELECT COUNT(*) AS ni_c FROM ni_podcast WHERE ni_podcast_name LIKE ? OR ni_description LIKE ? OR ni_host LIKE ?')
    .get(ni_Like, ni_Like, ni_Like).ni_c;
  const ni_PodRows = ni_Db
    .prepare('SELECT * FROM ni_podcast WHERE ni_podcast_name LIKE ? OR ni_description LIKE ? OR ni_host LIKE ? ORDER BY ni_subscriber_cnt DESC LIMIT ? OFFSET ?')
    .all(ni_Like, ni_Like, ni_Like, ni_P.size, ni_P.offset);

  const ni_EpTotal = ni_Db
    .prepare('SELECT COUNT(*) AS ni_c FROM ni_episode WHERE ni_status = \'pass\' AND (ni_title LIKE ? OR ni_description LIKE ? OR ni_podcast_name LIKE ?)')
    .get(ni_Like, ni_Like, ni_Like).ni_c;
  const ni_EpRows = ni_Db
    .prepare('SELECT * FROM ni_episode WHERE ni_status = \'pass\' AND (ni_title LIKE ? OR ni_description LIKE ? OR ni_podcast_name LIKE ?) ORDER BY ni_play_count DESC LIMIT ? OFFSET ?')
    .all(ni_Like, ni_Like, ni_Like, ni_P.size, ni_P.offset);

  const ni_CatMap = ni_PodcastCategoryMap();
  ni_Ok(ni_Res, {
    keyword: ni_Kw,
    page: ni_P.page,
    size: ni_P.size,
    podcastTotal: ni_PodTotal,
    episodeTotal: ni_EpTotal,
    total: ni_PodTotal + ni_EpTotal,
    podcasts: ni_PodRows.map(function (ni_Row) { return ni_MapPodcast(ni_Row, ni_CatMap.get(ni_Row.ni_podcast_id)); }),
    episodes: ni_EpRows.map(ni_MapEpisode)
  });
}

/* ---------- 4.6 首页聚合 ---------- */
/* 首页运营位配置：data/home.json 只存 ID 与展示文案，具体内容实时查库，
 * 这样前台三块内容（为你推荐 / 编辑精选 / TA 们）的顺序完全由配置决定。 */
function ni_ReadHomeConfig() {
  try {
    const ni_Raw = ni_Fs.readFileSync(ni_Path.join(ni_Root, 'data', 'home.json'), 'utf8');
    return JSON.parse(ni_Raw);
  } catch (ni_e) {
    return null;
  }
}

function ni_HomeSections() {
  const ni_Cfg = ni_ReadHomeConfig();
  if (!ni_Cfg) return null;

  const ni_EpStmt = ni_Db.prepare('SELECT * FROM ni_episode WHERE ni_episode_id = ?');
  const ni_PodStmt = ni_Db.prepare('SELECT * FROM ni_podcast WHERE ni_podcast_id = ?');
  const ni_TopCommentStmt = ni_Db.prepare('SELECT * FROM ni_comment WHERE ni_episode_id = ? AND ni_status = 1 ORDER BY ni_like_count DESC LIMIT 1');
  const ni_LatestEpStmt = ni_Db.prepare('SELECT * FROM ni_episode WHERE ni_podcast_id = ? AND ni_status = \'pass\' ORDER BY ni_publish_time DESC LIMIT 1');

  const ni_Recommend = (ni_Cfg.recommend || []).map(function (ni_Item) {
    const ni_Row = ni_EpStmt.get(ni_Item.episodeId);
    if (!ni_Row) return null;
    return {
      id: ni_Row.ni_episode_id,
      title: ni_Row.ni_title,
      cover: ni_Row.ni_cover,
      podcastId: ni_Row.ni_podcast_id,
      podcastName: ni_Row.ni_podcast_name,
      meta: ni_Item.meta || ''
    };
  }).filter(Boolean);

  const ni_EditorPicks = (ni_Cfg.editorPicks || []).map(function (ni_Id) {
    const ni_Row = ni_EpStmt.get(ni_Id);
    if (!ni_Row) return null;
    const ni_Cmt = ni_TopCommentStmt.get(ni_Id);
    return {
      id: ni_Row.ni_episode_id,
      title: ni_Row.ni_title,
      cover: ni_Row.ni_cover,
      podcastId: ni_Row.ni_podcast_id,
      podcastName: ni_Row.ni_podcast_name,
      podcastCover: (ni_PodStmt.get(ni_Row.ni_podcast_id) || {}).ni_cover || ni_Row.ni_cover,
      quote: ni_Cmt ? { userName: ni_Cmt.ni_user_name, content: ni_Cmt.ni_content } : null,
      listenCount: ni_Row.ni_play_count,
      commentCount: ni_Row.ni_comment_count
    };
  }).filter(Boolean);

  const ni_NewPods = (ni_Cfg.newPods || []).map(function (ni_Item) {
    const ni_Pid = typeof ni_Item === 'string' ? ni_Item : ni_Item.podcastId;
    const ni_Pod = ni_PodStmt.get(ni_Pid);
    if (!ni_Pod) return null;
    const ni_Ep = ni_LatestEpStmt.get(ni_Pid);
    return {
      podcastId: ni_Pid,
      name: ni_Pod.ni_podcast_name,
      cover: ni_Pod.ni_cover,
      episodeId: ni_Ep ? ni_Ep.ni_episode_id : '',
      title: ni_Ep ? ni_Ep.ni_title : ni_Pod.ni_description,
      duration: ni_Ep ? ni_Ep.ni_duration : 0,
      publishTime: ni_Ep ? ni_Ep.ni_publish_time : '',
      meta: typeof ni_Item === 'string' ? '' : (ni_Item.meta || '')
    };
  }).filter(Boolean);

  let ni_Player = null;
  if (ni_Cfg.player && ni_Cfg.player.episodeId) {
    const ni_Ep = ni_EpStmt.get(ni_Cfg.player.episodeId);
    if (ni_Ep) {
      ni_Player = {
        episodeId: ni_Ep.ni_episode_id,
        title: ni_Ep.ni_title,
        podcastId: ni_Ep.ni_podcast_id,
        podcastName: ni_Ep.ni_podcast_name,
        cover: ni_Ep.ni_cover,
        duration: ni_Ep.ni_duration,
        progress: Number(ni_Cfg.player.progress) || 0
      };
    }
  }

  return {
    recommend: ni_Recommend,
    editorPicks: ni_EditorPicks,
    newPods: ni_NewPods,
    player: ni_Player
  };
}

function ni_HandleRecommend(ni_Res) {
  const ni_CatRows = ni_Db.prepare('SELECT * FROM ni_category ORDER BY ni_sort').all();
  const ni_CatMap = ni_PodcastCategoryMap();

  /* 轮播：取播放量最高的 4 条通过审核的单集 */
  const ni_BannerRows = ni_Db
    .prepare('SELECT * FROM ni_episode WHERE ni_status = \'pass\' ORDER BY ni_play_count DESC LIMIT 4')
    .all();
  const ni_Banners = ni_BannerRows.map(function (ni_Row, ni_Idx) {
    const ni_Tags = ['本周精选', '深度长文', '生活科学', '设计观察'];
    return {
      id: 'banner-0' + (ni_Idx + 1),
      title: ni_Row.ni_title,
      tag: ni_Tags[ni_Idx] || '编辑推荐',
      cover: ni_Row.ni_cover,
      episodeId: ni_Row.ni_episode_id
    };
  });

  const ni_PodRows = ni_Db
    .prepare('SELECT * FROM ni_podcast ORDER BY ni_subscriber_cnt DESC LIMIT 5')
    .all();

  ni_Ok(ni_Res, {
    banners: ni_Banners,
    home: ni_HomeSections(),
    categories: ni_CatRows.map(function (ni_Row) {
      return { id: ni_Row.ni_category_id, name: ni_Row.ni_category_name };
    }),
    podcasts: ni_PodRows.map(function (ni_Row) {
      return ni_MapPodcast(ni_Row, ni_CatMap.get(ni_Row.ni_podcast_id));
    })
  });
}

/* ---------- 4.7 分类列表 ---------- */
function ni_HandleCategoryList(ni_Res) {
  const ni_Rows = ni_Db.prepare('SELECT * FROM ni_category ORDER BY ni_sort').all();
  return ni_Ok(ni_Res, ni_Rows.map(function (ni_Row) {
    return { id: ni_Row.ni_category_id, name: ni_Row.ni_category_name };
  }));
}

/* ---------- 4.8 登录 ---------- */
async function ni_HandleLogin(ni_Req, ni_Res) {
  const ni_Body = await ni_ReadBody(ni_Req);
  const ni_Username = String(ni_Body.username || '').trim();
  const ni_Password = String(ni_Body.password || '');
  const ni_CaptchaId = String(ni_Body.captchaId || '');
  const ni_Captcha = String(ni_Body.captcha || '');

  if (!ni_Username || !ni_Password) {
    return ni_Fail(ni_Res, '用户名和密码不能为空');
  }

  /* 服务端校验图形验证码：防止绕过前端直接调用接口 */
  const ni_Cap = ni_CaptchaVerify(ni_CaptchaId, ni_Captcha);
  if (!ni_Cap.ok) {
    const ni_Msg = ni_Cap.reason === 'expired'
      ? '验证码已失效，请重新获取'
      : ni_Cap.reason === 'missing'
        ? '请先获取图形验证码'
        : '验证码不正确';
    return ni_Fail(ni_Res, ni_Msg, 200, ni_CODE_CAPTCHA);
  }

  const ni_Row = ni_Db.prepare('SELECT * FROM ni_user WHERE ni_username = ?').get(ni_Username);
  if (!ni_Row) return ni_Fail(ni_Res, '用户名或密码错误');
  if (!ni_VerifyPassword(ni_Password, ni_Row.ni_password)) return ni_Fail(ni_Res, '用户名或密码错误');
  if (ni_Row.ni_status !== 1) return ni_Fail(ni_Res, '账号已被禁用');

  const ni_Token = ni_CreateToken(ni_Row);
  ni_Ok(ni_Res, {
    token: ni_Token,
    expireIn: ni_TOKEN_TTL / 1000,
    user: ni_MapUser(ni_Row)
  });
}

/* ---------- 4.8 注册 ---------- */
async function ni_HandleRegister(ni_Req, ni_Res) {
  const ni_Body = await ni_ReadBody(ni_Req);
  const ni_Username = String(ni_Body.username || '').trim();
  const ni_Password = String(ni_Body.password || '');
  const ni_Nickname = String(ni_Body.nickname || '').trim() || ni_Username;
  const ni_Email = String(ni_Body.email || '').trim();
  const ni_Phone = String(ni_Body.phone || '').trim();
  const ni_CaptchaId = String(ni_Body.captchaId || '');
  const ni_Captcha = String(ni_Body.captcha || '');

  /* 服务端校验图形验证码 */
  const ni_Cap = ni_CaptchaVerify(ni_CaptchaId, ni_Captcha);
  if (!ni_Cap.ok) {
    const ni_Msg = ni_Cap.reason === 'expired'
      ? '验证码已失效，请重新获取'
      : ni_Cap.reason === 'missing'
        ? '请先获取图形验证码'
        : '验证码不正确';
    return ni_Fail(ni_Res, ni_Msg, 200, ni_CODE_CAPTCHA);
  }

  if (!/^[A-Za-z0-9_]{4,20}$/.test(ni_Username)) {
    return ni_Fail(ni_Res, '用户名须为 4-20 位字母、数字或下划线');
  }
  if (ni_Password.length < 6 || ni_Password.length > 32) {
    return ni_Fail(ni_Res, '密码长度须为 6-32 位');
  }
  if (ni_Email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(ni_Email)) {
    return ni_Fail(ni_Res, '邮箱格式不正确');
  }
  if (ni_Phone && !/^1[3-9]\d{9}$/.test(ni_Phone)) {
    return ni_Fail(ni_Res, '手机号格式不正确');
  }

  const ni_Exists = ni_Db.prepare('SELECT ni_user_id FROM ni_user WHERE ni_username = ?').get(ni_Username);
  if (ni_Exists) return ni_Fail(ni_Res, '该用户名已被注册');

  if (ni_Email) {
    const ni_EmailExists = ni_Db.prepare('SELECT ni_user_id FROM ni_user WHERE ni_email = ?').get(ni_Email);
    if (ni_EmailExists) return ni_Fail(ni_Res, '该邮箱已被注册');
  }

  const ni_Stmt = ni_Db.prepare(
    'INSERT INTO ni_user (ni_username, ni_password, ni_nickname, ni_email, ni_phone, ni_avatar, ' +
      'ni_signature, ni_role, ni_status, ni_created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)'
  );
  ni_Stmt.run(
    ni_Username, ni_HashPassword(ni_Password), ni_Nickname,
    ni_Email || null, ni_Phone || null,
    '../images/avatar-user.svg', '', 'user', ni_Now()
  );

  const ni_Row = ni_Db.prepare('SELECT * FROM ni_user WHERE ni_username = ?').get(ni_Username);

  /* 注册成功即建立会话：直接下发 token，前端无需再调一次登录接口 */
  const ni_Token = ni_CreateToken(ni_Row);
  ni_Ok(ni_Res, {
    token: ni_Token,
    expireIn: ni_TOKEN_TTL / 1000,
    user: ni_MapUser(ni_Row)
  });
}

/* ---------- 4.8 图形验证码 ---------- */
/* 返回 { captchaId, image }，image 为 data:image/svg+xml;base64,... 可直接放进 img.src */
function ni_HandleCaptchaGet(ni_Res) {
  const ni_Item = ni_CaptchaCreate();
  const ni_Svg = ni_CaptchaSvg(ni_Item.code);
  const ni_Base64 = Buffer.from(ni_Svg, 'utf8').toString('base64');
  ni_Ok(ni_Res, {
    captchaId: ni_Item.captchaId,
    image: 'data:image/svg+xml;base64,' + ni_Base64,
    expireIn: ni_CAPTCHA_TTL / 1000
  });
}

/* ---------- 4.9 当前用户信息 ---------- */
function ni_HandleProfile(ni_Res, ni_Session) {
  const ni_Row = ni_Db.prepare('SELECT * FROM ni_user WHERE ni_user_id = ?').get(ni_Session.userId);
  if (!ni_Row) return ni_NotFound(ni_Res, '用户不存在');
  ni_Ok(ni_Res, ni_MapUser(ni_Row));
}

/* ---------- 4.10 订阅 ---------- */
function ni_HandleSubList(ni_Res, ni_Session) {
  const ni_Rows = ni_Db
    .prepare(
      'SELECT p.* FROM ni_podcast p JOIN ni_subscription s ON s.ni_podcast_id = p.ni_podcast_id ' +
        'WHERE s.ni_user_id = ? ORDER BY s.ni_created_at DESC'
    )
    .all(ni_Session.userId);
  const ni_CatMap = ni_PodcastCategoryMap();
  ni_Ok(ni_Res, ni_Rows.map(function (ni_Row) {
    return ni_MapPodcast(ni_Row, ni_CatMap.get(ni_Row.ni_podcast_id));
  }));
}

function ni_HandleSubCreate(ni_Res, ni_Session, ni_PodcastId) {
  const ni_Pod = ni_Db.prepare('SELECT ni_podcast_id FROM ni_podcast WHERE ni_podcast_id = ?').get(ni_PodcastId);
  if (!ni_Pod) return ni_NotFound(ni_Res, '播客不存在');

  const ni_Exists = ni_Db
    .prepare('SELECT ni_sub_id FROM ni_subscription WHERE ni_user_id = ? AND ni_podcast_id = ?')
    .get(ni_Session.userId, ni_PodcastId);
  if (!ni_Exists) {
    ni_Db.prepare('INSERT INTO ni_subscription (ni_user_id, ni_podcast_id, ni_created_at) VALUES (?, ?, ?)')
      .run(ni_Session.userId, ni_PodcastId, ni_Now());
  }
  ni_Ok(ni_Res, { podcastId: ni_PodcastId, subscribed: true });
}

function ni_HandleSubDelete(ni_Res, ni_Session, ni_PodcastId) {
  ni_Db.prepare('DELETE FROM ni_subscription WHERE ni_user_id = ? AND ni_podcast_id = ?')
    .run(ni_Session.userId, ni_PodcastId);
  ni_Ok(ni_Res, { podcastId: ni_PodcastId, subscribed: false });
}

/* ---------- 4.11 LLM 摘要 ---------- */
async function ni_HandleAiSummary(ni_Req, ni_Res) {
  const ni_Body = await ni_ReadBody(ni_Req);
  const ni_EpisodeId = String(ni_Body.episodeId || '').trim();
  if (!ni_EpisodeId) return ni_Fail(ni_Res, '缺少 episodeId');

  const ni_Row = ni_Db.prepare('SELECT * FROM ni_episode WHERE ni_episode_id = ?').get(ni_EpisodeId);
  if (!ni_Row) return ni_NotFound(ni_Res, '单集不存在');

  /* 已生成过则直接返回缓存 */
  if (ni_Row.ni_ai_summary) {
    return ni_Ok(ni_Res, { episodeId: ni_EpisodeId, summary: ni_Row.ni_ai_summary, source: 'cache' });
  }

  const ni_Chapters = JSON.parse(ni_Row.ni_chapters || '[]');
  const ni_Prompt =
    '你是播客内容编辑。请根据下面这期节目的信息，写一段 120 字以内的中文摘要，' +
    '突出核心观点，不要罗列时间轴，不要用"本期节目"开头。\n\n' +
    '标题：' + ni_Row.ni_title + '\n' +
    '播客：' + ni_Row.ni_podcast_name + '\n' +
    '简介：' + ni_Row.ni_description + '\n' +
    '章节：' + ni_Chapters.map(function (ni_C) { return ni_C.title; }).join(' / ');

  /* 与 RAG 模块共用同一套环境变量，兼容旧的 ni_LLM_* 命名 */
  const ni_ApiKey = process.env.LLM_API_KEY || process.env.ni_LLM_API_KEY || '';
  const ni_ApiBase = (process.env.LLM_BASE_URL || process.env.ni_LLM_BASE_URL ||
    'https://api.siliconflow.cn/v1').replace(/\/+$/, '');
  const ni_Model = process.env.LLM_MODEL || process.env.ni_LLM_MODEL || 'deepseek-ai/DeepSeek-V4-Flash';

  let ni_Summary = '';
  let ni_Source = 'mock';

  if (ni_ApiKey) {
    try {
      const ni_Resp = await fetch(ni_ApiBase + '/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + ni_ApiKey
        },
        body: JSON.stringify({
          model: ni_Model,
          messages: [{ role: 'user', content: ni_Prompt }],
          temperature: 0.6,
          max_tokens: 400
        })
      });
      if (ni_Resp.ok) {
        const ni_Json = await ni_Resp.json();
        ni_Summary = (ni_Json.choices && ni_Json.choices[0] && ni_Json.choices[0].message.content || '').trim();
        if (ni_Summary) ni_Source = 'llm';
      }
    } catch (ni_e) {
      console.warn('[ai] 调用大模型失败，降级到本地摘要：', ni_e.message);
    }
  }

  /* 无 key 或调用失败时的本地摘要（按章节与简介拼装，保证功能可演示） */
  if (!ni_Summary) {
    const ni_FirstChapter = ni_Chapters[0] ? ni_Chapters[0].title : '开场';
    const ni_LastChapter = ni_Chapters.length ? ni_Chapters[ni_Chapters.length - 1].title : '';
    const ni_Plain = String(ni_Row.ni_description || '').replace(/\s+/g, ' ').trim();
    const ni_Core = ni_Plain.split(/[。\n]/).filter(function (ni_S) { return ni_S.trim().length > 8; })[0] || ni_Plain.slice(0, 60);
    ni_Summary =
      '这期「' + ni_Row.ni_podcast_name + '」从「' + ni_FirstChapter + '」切入，' +
      ni_Core.trim() + '。' +
      (ni_LastChapter ? '收尾落在「' + ni_LastChapter + '」，给出可带回日常的判断框架。' : '');
    ni_Summary = ni_Summary.slice(0, 140);
    ni_Source = 'mock';
  }

  ni_Db.prepare('UPDATE ni_episode SET ni_ai_summary = ? WHERE ni_episode_id = ?').run(ni_Summary, ni_EpisodeId);
  ni_Ok(ni_Res, { episodeId: ni_EpisodeId, summary: ni_Summary, source: ni_Source });
}

/* ---------- 4.12 仪表盘统计 ---------- */
function ni_HandleStatOverview(ni_Res) {
  const ni_TotalEpisodes = ni_Db.prepare('SELECT COUNT(*) AS ni_c FROM ni_episode').get().ni_c;
  const ni_Pending = ni_Db.prepare('SELECT COUNT(*) AS ni_c FROM ni_episode WHERE ni_status = \'pending\'').get().ni_c;
  const ni_Pass = ni_Db.prepare('SELECT COUNT(*) AS ni_c FROM ni_episode WHERE ni_status = \'pass\'').get().ni_c;
  const ni_Reject = ni_Db.prepare('SELECT COUNT(*) AS ni_c FROM ni_episode WHERE ni_status = \'reject\'').get().ni_c;
  const ni_PodcastCount = ni_Db.prepare('SELECT COUNT(*) AS ni_c FROM ni_podcast').get().ni_c;
  const ni_UserCount = ni_Db.prepare('SELECT COUNT(*) AS ni_c FROM ni_user').get().ni_c;
  const ni_CommentCount = ni_Db.prepare('SELECT COUNT(*) AS ni_c FROM ni_comment').get().ni_c;

  /* 图表 1：各播客下的单集数量（柱状图数据） */
  const ni_ByPodcast = ni_Db
    .prepare('SELECT ni_podcast_name AS ni_name, COUNT(*) AS ni_value FROM ni_episode GROUP BY ni_podcast_id ORDER BY ni_value DESC')
    .all()
    .map(function (ni_Row) { return { name: ni_Row.ni_name, value: ni_Row.ni_value }; });

  /* 图表 2：按分类统计单集数（饼图数据） */
  const ni_ByCategory = ni_Db
    .prepare(
      'SELECT c.ni_category_name AS ni_name, COUNT(DISTINCT e.ni_episode_id) AS ni_value ' +
        'FROM ni_category c ' +
        'JOIN ni_podcast_category pc ON pc.ni_category_id = c.ni_category_id ' +
        'LEFT JOIN ni_episode e ON e.ni_podcast_id = pc.ni_podcast_id ' +
        'GROUP BY c.ni_category_id ORDER BY c.ni_sort'
    )
    .all()
    .map(function (ni_Row) { return { name: ni_Row.ni_name, value: ni_Row.ni_value }; });

  /* 图表 3：近 7 天发布量（折线图数据，按发布日期归组） */
  const ni_Recent = ni_Db
    .prepare('SELECT substr(ni_publish_time, 1, 10) AS ni_day, COUNT(*) AS ni_value FROM ni_episode GROUP BY ni_day ORDER BY ni_day ASC')
    .all()
    .map(function (ni_Row) { return { name: ni_Row.ni_day.slice(5), value: ni_Row.ni_value }; });

  ni_Ok(ni_Res, {
    summary: {
      total: ni_TotalEpisodes,
      pending: ni_Pending,
      pass: ni_Pass,
      reject: ni_Reject,
      podcastCount: ni_PodcastCount,
      userCount: ni_UserCount,
      commentCount: ni_CommentCount
    },
    byPodcast: ni_ByPodcast,
    byCategory: ni_ByCategory,
    recent: ni_Recent
  });
}

/* ---------- 4.13 后台实体 CRUD ---------- */

/* 表配置：实体名 → 表名 / 主键 / 允许写入的字段 */
const ni_ENTITIES = {
  podcasts: {
    table: 'ni_podcast',
    pk: 'ni_podcast_id',
    fields: {
      id: 'ni_podcast_id',
      name: 'ni_podcast_name',
      cover: 'ni_cover',
      description: 'ni_description',
      host: 'ni_host',
      subscriberCount: 'ni_subscriber_cnt',
      episodeCount: 'ni_episode_count',
      updateFrequency: 'ni_update_frequency'
    }
  },
  episodes: {
    table: 'ni_episode',
    pk: 'ni_episode_id',
    fields: {
      id: 'ni_episode_id',
      podcastId: 'ni_podcast_id',
      title: 'ni_title',
      podcastName: 'ni_podcast_name',
      cover: 'ni_cover',
      author: 'ni_author',
      duration: 'ni_duration',
      playCount: 'ni_play_count',
      commentCount: 'ni_comment_count',
      likeCount: 'ni_like_count',
      publishTime: 'ni_publish_time',
      description: 'ni_description',
      chapters: 'ni_chapters',
      status: 'ni_status'
    }
  },
  users: {
    table: 'ni_user',
    pk: 'ni_user_id',
    fields: {
      username: 'ni_username',
      nickname: 'ni_nickname',
      email: 'ni_email',
      phone: 'ni_phone',
      signature: 'ni_signature',
      role: 'ni_role',
      status: 'ni_status'
    }
  }
};

/* 章节 JSON 规范化：空值返回 []，非法 JSON 或非数组返回 null */
function ni_ChaptersText(ni_Value) {
  if (ni_Value === undefined || ni_Value === null || ni_Value === '') return '[]';
  try {
    const ni_Parsed = JSON.parse(String(ni_Value));
    return Array.isArray(ni_Parsed) ? JSON.stringify(ni_Parsed) : null;
  } catch (ni_e) {
    return null;
  }
}

/* 生成安全的自增 id（podcast-06 / ep-011 形式） */
function ni_NextId(ni_Entity) {
  if (ni_Entity === 'podcasts') {
    const ni_Row = ni_Db.prepare('SELECT ni_podcast_id AS ni_id FROM ni_podcast ORDER BY ni_podcast_id DESC LIMIT 1').get();
    const ni_Num = ni_Row ? parseInt(String(ni_Row.ni_id).replace(/\D/g, ''), 10) + 1 : 1;
    return 'podcast-' + String(ni_Num).padStart(2, '0');
  }
  if (ni_Entity === 'episodes') {
    const ni_Row = ni_Db.prepare('SELECT ni_episode_id AS ni_id FROM ni_episode ORDER BY ni_episode_id DESC LIMIT 1').get();
    const ni_Num = ni_Row ? parseInt(String(ni_Row.ni_id).replace(/\D/g, ''), 10) + 1 : 1;
    return 'ep-' + String(ni_Num).padStart(3, '0');
  }
  return null;
}

function ni_HandleAdminList(ni_Res, ni_Entity, ni_Query) {
  const ni_Cfg = ni_ENTITIES[ni_Entity];
  if (!ni_Cfg) return ni_NotFound(ni_Res, '不支持的实体');

  const ni_P = ni_Paging(ni_Query);
  const ni_Kw = (ni_Query.get('kw') || '').trim();

  /* 各实体的可搜索字段 */
  const ni_SearchFields = {
    podcasts: ['ni_podcast_name', 'ni_host', 'ni_description'],
    episodes: ['ni_title', 'ni_podcast_name', 'ni_author'],
    users: ['ni_username', 'ni_nickname', 'ni_email']
  }[ni_Entity];

  let ni_Where = 'WHERE 1=1';
  const ni_Params = [];
  if (ni_Kw) {
    ni_Where += ' AND (' + ni_SearchFields.map(function (ni_F) { return ni_F + ' LIKE ?'; }).join(' OR ') + ')';
    ni_SearchFields.forEach(function () { ni_Params.push('%' + ni_Kw + '%'); });
  }

  /* 只读实体：单集可按状态筛选（与仪表盘联动） */
  if (ni_Entity === 'episodes') {
    const ni_Status = (ni_Query.get('status') || '').trim();
    if (ni_Status && ni_Status !== 'all') {
      ni_Where += ' AND ni_status = ?';
      ni_Params.push(ni_Status);
    }
  }

  const ni_TotalRow = ni_Db.prepare('SELECT COUNT(*) AS ni_c FROM ' + ni_Cfg.table + ' ' + ni_Where).get(...ni_Params);
  const ni_OrderBy = ni_Entity === 'users' ? 'ni_user_id ASC'
    : ni_Entity === 'podcasts' ? 'ni_subscriber_cnt DESC'
      : 'ni_publish_time DESC';
  const ni_Rows = ni_Db
    .prepare('SELECT * FROM ' + ni_Cfg.table + ' ' + ni_Where + ' ORDER BY ' + ni_OrderBy + ' LIMIT ? OFFSET ?')
    .all(...ni_Params, ni_P.size, ni_P.offset);

  /* 转成前端字段名 */
  const ni_List = ni_Rows.map(function (ni_Row) {
    if (ni_Entity === 'podcasts') return ni_MapPodcast(ni_Row, []);
    if (ni_Entity === 'episodes') return ni_MapEpisode(ni_Row);
    const ni_U = ni_MapUser(ni_Row);
    ni_U.status = ni_Row.ni_status;
    return ni_U;
  });

  ni_Ok(ni_Res, { total: ni_TotalRow.ni_c, page: ni_P.page, size: ni_P.size, list: ni_List });
}

async function ni_HandleAdminCreate(ni_Req, ni_Res, ni_Entity) {
  const ni_Cfg = ni_ENTITIES[ni_Entity];
  if (!ni_Cfg) return ni_NotFound(ni_Res, '不支持的实体');

  const ni_Body = await ni_ReadBody(ni_Req);

  /* 章节以 JSON 数组文本入库，非法 JSON 直接拒绝 */
  if (ni_Entity === 'episodes' && ni_Body.chapters !== undefined) {
    const ni_Chapters = ni_ChaptersText(ni_Body.chapters);
    if (ni_Chapters === null) return ni_Fail(ni_Res, '章节必须是合法的 JSON 数组');
    ni_Body.chapters = ni_Chapters;
  }

  const ni_Columns = [];
  const ni_Values = [];
  const ni_Placeholders = [];
  let ni_NewId = null;

  Object.keys(ni_Cfg.fields).forEach(function (ni_Key) {
    if (ni_Key === 'id' && ni_Entity !== 'users') return; /* id 自动生成 */
    if (ni_Body[ni_Key] === undefined) return;
    ni_Columns.push(ni_Cfg.fields[ni_Key]);
    ni_Values.push(ni_Body[ni_Key]);
    ni_Placeholders.push('?');
  });

  /* 必填校验 */
  if (ni_Entity === 'podcasts' && !ni_Body.name) return ni_Fail(ni_Res, '播客名称不能为空');
  if (ni_Entity === 'episodes' && (!ni_Body.title || !ni_Body.podcastId)) return ni_Fail(ni_Res, '标题与所属播客不能为空');
  if (ni_Entity === 'users' && (!ni_Body.username || !ni_Body.nickname)) return ni_Fail(ni_Res, '用户名与昵称不能为空');

  /* 自动补主键与时间字段 */
  if (ni_Entity === 'podcasts') {
    ni_NewId = ni_NextId('podcasts');
    ni_Columns.push('ni_podcast_id'); ni_Values.push(ni_NewId); ni_Placeholders.push('?');
    ni_Columns.push('ni_created_at'); ni_Values.push(ni_Now()); ni_Placeholders.push('?');
  } else if (ni_Entity === 'episodes') {
    ni_NewId = ni_NextId('episodes');
    ni_Columns.push('ni_episode_id'); ni_Values.push(ni_NewId); ni_Placeholders.push('?');
    ni_Columns.push('ni_created_at'); ni_Values.push(ni_Now()); ni_Placeholders.push('?');
    /* 单集需要冗余播客名与封面，若未传则从播客表补 */
    if (!ni_Body.podcastName || !ni_Body.cover) {
      const ni_Pod = ni_Db.prepare('SELECT * FROM ni_podcast WHERE ni_podcast_id = ?').get(ni_Body.podcastId);
      if (!ni_Pod) return ni_Fail(ni_Res, '所属播客不存在');
      if (!ni_Body.podcastName) { ni_Columns.push('ni_podcast_name'); ni_Values.push(ni_Pod.ni_podcast_name); ni_Placeholders.push('?'); }
      if (!ni_Body.cover) { ni_Columns.push('ni_cover'); ni_Values.push(ni_Pod.ni_cover); ni_Placeholders.push('?'); }
    }
    if (!ni_Body.publishTime) { ni_Columns.push('ni_publish_time'); ni_Values.push(ni_Now()); ni_Placeholders.push('?'); }
    if (ni_Body.chapters === undefined) {
      ni_Columns.push('ni_chapters'); ni_Values.push('[]'); ni_Placeholders.push('?');
    }
  } else if (ni_Entity === 'users') {
    ni_Columns.push('ni_password'); ni_Values.push(ni_HashPassword(ni_Body.password || '123456')); ni_Placeholders.push('?');
    ni_Columns.push('ni_created_at'); ni_Values.push(ni_Now()); ni_Placeholders.push('?');
    if (ni_Body.avatar === undefined) { ni_Columns.push('ni_avatar'); ni_Values.push('../images/avatar-user.svg'); ni_Placeholders.push('?'); }
  }

  try {
    const ni_Result = ni_Db.prepare(
      'INSERT INTO ' + ni_Cfg.table + ' (' + ni_Columns.join(', ') + ') VALUES (' + ni_Placeholders.join(', ') + ')'
    ).run(...ni_Values);
    /* 返回新记录 id，便于前端与自测脚本继续使用（用户表取自增主键） */
    ni_Ok(ni_Res, { created: true, id: ni_NewId || Number(ni_Result.lastInsertRowid) });
  } catch (ni_e) {
    return ni_Fail(ni_Res, '新增失败：' + ni_e.message);
  }
}

async function ni_HandleAdminUpdate(ni_Req, ni_Res, ni_Entity, ni_Id) {
  const ni_Cfg = ni_ENTITIES[ni_Entity];
  if (!ni_Cfg) return ni_NotFound(ni_Res, '不支持的实体');

  const ni_Body = await ni_ReadBody(ni_Req);

  if (ni_Entity === 'episodes' && ni_Body.chapters !== undefined) {
    const ni_Chapters = ni_ChaptersText(ni_Body.chapters);
    if (ni_Chapters === null) return ni_Fail(ni_Res, '章节必须是合法的 JSON 数组');
    ni_Body.chapters = ni_Chapters;
  }

  const ni_Sets = [];
  const ni_Values = [];

  Object.keys(ni_Cfg.fields).forEach(function (ni_Key) {
    if (ni_Key === 'id' && ni_Entity !== 'users') return;
    if (ni_Body[ni_Key] === undefined) return;
    ni_Sets.push(ni_Cfg.fields[ni_Key] + ' = ?');
    ni_Values.push(ni_Body[ni_Key]);
  });

  if (!ni_Sets.length) return ni_Fail(ni_Res, '没有需要更新的字段');

  /* 用户改密码需重新哈希 */
  if (ni_Entity === 'users' && ni_Body.password) {
    ni_Sets.push('ni_password = ?');
    ni_Values.push(ni_HashPassword(ni_Body.password));
  }

  ni_Values.push(ni_Id);
  try {
    const ni_Result = ni_Db
      .prepare('UPDATE ' + ni_Cfg.table + ' SET ' + ni_Sets.join(', ') + ' WHERE ' + ni_Cfg.pk + ' = ?')
      .run(...ni_Values);
    if (!ni_Result.changes) return ni_NotFound(ni_Res, '记录不存在');
  } catch (ni_e) {
    return ni_Fail(ni_Res, '修改失败：' + ni_e.message);
  }
  ni_Ok(ni_Res, { updated: true, id: ni_Id });
}

function ni_HandleAdminDelete(ni_Res, ni_Entity, ni_Id) {
  const ni_Cfg = ni_ENTITIES[ni_Entity];
  if (!ni_Cfg) return ni_NotFound(ni_Res, '不支持的实体');

  try {
    const ni_Result = ni_Db.prepare('DELETE FROM ' + ni_Cfg.table + ' WHERE ' + ni_Cfg.pk + ' = ?').run(ni_Id);
    if (!ni_Result.changes) return ni_NotFound(ni_Res, '记录不存在');
  } catch (ni_e) {
    return ni_Fail(ni_Res, '删除失败：' + ni_e.message);
  }
  ni_Ok(ni_Res, { deleted: true, id: ni_Id });
}

/* 控制器方法由 RESTful 路由与鉴权中间件复用。 */
module.exports = {
  niGetTokenUser: ni_GetTokenUser,
  niHandlePodcastList: ni_HandlePodcastList,
  niHandlePodcastDetail: ni_HandlePodcastDetail,
  niHandleEpisodeList: ni_HandleEpisodeList,
  niHandleEpisodeDetail: ni_HandleEpisodeDetail,
  niHandleSearch: ni_HandleSearch,
  niHandleRecommend: ni_HandleRecommend,
  niHandleCategoryList: ni_HandleCategoryList,
  niHandleLogin: ni_HandleLogin,
  niHandleRegister: ni_HandleRegister,
  niHandleCaptchaGet: ni_HandleCaptchaGet,
  niHandleProfile: ni_HandleProfile,
  niHandleSubList: ni_HandleSubList,
  niHandleSubCreate: ni_HandleSubCreate,
  niHandleSubDelete: ni_HandleSubDelete,
  niHandleAiSummary: ni_HandleAiSummary,
  niHandleStatOverview: ni_HandleStatOverview,
  niHandleAdminList: ni_HandleAdminList,
  niHandleAdminCreate: ni_HandleAdminCreate,
  niHandleAdminUpdate: ni_HandleAdminUpdate,
  niHandleAdminDelete: ni_HandleAdminDelete
};
