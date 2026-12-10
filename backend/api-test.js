/* ================================================================
 * api-test.js —— 后端接口自测脚本
 * 项目：小宇宙 App 模仿（网页设计与开发三级项目）
 * 作者：倪紫微    学号：24002120421
 * 本次修改：2026-12-06 | 大模型：Kimi-K3.1-Pro
 * 创建时间：2026-11-29 14:10
 * 最后修改：2026-12-02 13:55（自测前加载 backend/.env，确保 LLM 来源断言准确）
 *
 * 作用：启动服务器后自动跑一遍全部接口，打印每条的请求与响应摘要
 * 运行：node backend/api-test.js
 *
 * 关于验证码：登录与注册都要带 captchaId + captcha。为了不破坏安全性，
 * 本项目没有留「测试后门」；脚本改为自己从 SVG 的字形轮廓反推答案
 * （与服务端同一个字体文件和同一套解析逻辑），这样测试的是真实链路。
 * ================================================================ */

'use strict';

const ni_path = require('node:path');
require('dotenv').config({ path: ni_path.join(__dirname, '.env'), quiet: true });
const { niLoadFont: ni_LoadFont } = require(ni_path.join(__dirname, 'ttf-glyph.js'));

const ni_Base = 'http://localhost:8421';

let ni_Pass = 0;
let ni_FailCount = 0;

/* 字形指纹表：字符 → 轮廓前 8 个数字串，用于从 SVG path 反推答案 */
let ni_GlyphFp = null;

function ni_BuildFingerprint() {
  if (ni_GlyphFp) return ni_GlyphFp;
  ni_GlyphFp = {};

  const ni_Candidates = [
    'C:/Windows/Fonts/arialbd.ttf',
    'C:/Windows/Fonts/arial.ttf',
    '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
  ];

  for (let ni_I = 0; ni_I < ni_Candidates.length; ni_I++) {
    try {
      const ni_Font = ni_LoadFont(ni_Candidates[ni_I]);
      const ni_Chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'.split('');
      ni_Chars.forEach(function (ni_Char) {
        const ni_Glyph = ni_Font.glyphForChar(ni_Char);
        const ni_Nums = (ni_Glyph.path.match(/-?\d+(?:\.\d+)?/g) || []).slice(0, 8).join(',');
        if (ni_Nums) ni_GlyphFp[ni_Nums] = ni_Char;
      });
      return ni_GlyphFp;
    } catch (ni_e) {
      /* 换下一个候选字体 */
    }
  }
  return ni_GlyphFp;
}

/* 取一张验证码并算出答案，返回 { captchaId, captcha } */
async function ni_GetCaptcha() {
  const ni_Resp = await ni_Call('GET', '/api/captcha');
  const ni_Data = ni_Resp.body && ni_Resp.body.data;
  if (!ni_Data || !ni_Data.image) throw new Error('获取验证码失败：' + JSON.stringify(ni_Resp.body));

  const ni_Svg = Buffer
    .from(ni_Data.image.replace('data:image/svg+xml;base64,', ''), 'base64')
    .toString('utf8');

  const ni_Fp = ni_BuildFingerprint();
  const ni_Paths = [];
  const ni_Re = /<path d="([^"]+)"/g;
  let ni_Match;
  while ((ni_Match = ni_Re.exec(ni_Svg)) !== null) ni_Paths.push(ni_Match[1]);

  const ni_Answer = ni_Paths.map(function (ni_Path) {
    const ni_Nums = (ni_Path.match(/-?\d+(?:\.\d+)?/g) || []).slice(0, 8).join(',');
    return ni_Fp[ni_Nums] || '?';
  }).join('');

  return { captchaId: ni_Data.captchaId, captcha: ni_Answer };
}

/* 带验证码的登录，返回 { status, body } */
async function ni_LoginWithCaptcha(ni_Username, ni_Password) {
  const ni_Cap = await ni_GetCaptcha();
  return ni_Call('POST', '/api/user/login', {
    username: ni_Username,
    password: ni_Password,
    captchaId: ni_Cap.captchaId,
    captcha: ni_Cap.captcha
  });
}

function ni_Log(ni_Mark, ni_Text) {
  console.log(ni_Mark + ' ' + ni_Text);
}

async function ni_Call(ni_Method, ni_Path, ni_Body, ni_Token) {
  const ni_Headers = { 'Content-Type': 'application/json' };
  if (ni_Token) ni_Headers['Authorization'] = 'Bearer ' + ni_Token;
  const ni_Options = { method: ni_Method, headers: ni_Headers };
  if (ni_Body) ni_Options.body = JSON.stringify(ni_Body);
  const ni_Resp = await fetch(ni_Base + ni_Path, ni_Options);
  const ni_Text = await ni_Resp.text();
  let ni_Json = null;
  try {
    ni_Json = JSON.parse(ni_Text);
  } catch (ni_e) {
    ni_Json = { parseError: ni_Text.slice(0, 120) };
  }
  return { status: ni_Resp.status, body: ni_Json };
}

function ni_Expect(ni_Name, ni_Cond, ni_Detail) {
  if (ni_Cond) {
    ni_Pass++;
    ni_Log('  [OK]', ni_Name + (ni_Detail ? ' —— ' + ni_Detail : ''));
  } else {
    ni_FailCount++;
    ni_Log('  [!!]', ni_Name + ' 失败' + (ni_Detail ? ' —— ' + ni_Detail : ''));
  }
}

async function ni_Main() {
  console.log('\n===== 小宇宙后端接口自测 =====\n');

  /* 1. 列表 */
  let ni_r = await ni_Call('GET', '/api/podcasts?page=1&size=3');
  ni_Expect('GET /api/podcasts 列表', ni_r.body.code === 0 && ni_r.body.data.list.length === 3,
    'total=' + (ni_r.body.data && ni_r.body.data.total));

  /* 2. 详情 */
  ni_r = await ni_Call('GET', '/api/podcasts/podcast-01');
  ni_Expect('GET /api/podcasts/:id 详情', ni_r.body.code === 0 && ni_r.body.data.podcast.id === 'podcast-01',
    (ni_r.body.data && ni_r.body.data.podcast && ni_r.body.data.podcast.name));

  /* 3. 单集列表 */
  ni_r = await ni_Call('GET', '/api/episodes?page=1&size=2');
  ni_Expect('GET /api/episodes 单集列表', ni_r.body.code === 0 && ni_r.body.data.list.length === 2,
    'total=' + (ni_r.body.data && ni_r.body.data.total));

  /* 4. 单集详情（含评论） */
  ni_r = await ni_Call('GET', '/api/episodes/ep-001');
  ni_Expect('GET /api/episodes/:id 详情含评论',
    ni_r.body.code === 0 && Array.isArray(ni_r.body.data.comments) && ni_r.body.data.comments.length > 0,
    '评论 ' + (ni_r.body.data && ni_r.body.data.comments && ni_r.body.data.comments.length) + ' 条');

  /* 5. 搜索 */
  ni_r = await ni_Call('GET', '/api/search?kw=' + encodeURIComponent('设计'));
  ni_Expect('GET /api/search 搜索', ni_r.body.code === 0 && ni_r.body.data.total > 0,
    '命中 ' + (ni_r.body.data && ni_r.body.data.total) + ' 条');

  /* 6. 推荐 */
  ni_r = await ni_Call('GET', '/api/recommend');
  ni_Expect('GET /api/recommend 首页聚合',
    ni_r.body.code === 0 && ni_r.body.data.banners.length > 0 && ni_r.body.data.categories.length > 0);

  /* 7. 验证码接口 */
  ni_r = await ni_Call('GET', '/api/captcha');
  ni_Expect('GET /api/captcha 下发验证码',
    ni_r.body.code === 0 && !!ni_r.body.data.captchaId &&
    String(ni_r.body.data.image).indexOf('data:image/svg+xml;base64,') === 0,
    'id 长度 ' + (ni_r.body.data && ni_r.body.data.captchaId ? ni_r.body.data.captchaId.length : 0));

  /* 8. 无验证码登录被拒 */
  ni_r = await ni_Call('POST', '/api/user/login', { username: '24002120421', password: 'admin123456' });
  ni_Expect('无验证码登录被拒', ni_r.body.code === 2, ni_r.body.message);

  /* 9. 未登录访问后台 -> 401 */
  ni_r = await ni_Call('GET', '/api/admin/episodes');
  ni_Expect('未登录访问后台被拦截', ni_r.status === 401 && ni_r.body.code === 401,
    'HTTP ' + ni_r.status + ' / code ' + ni_r.body.code);

  /* 10. 登录（带验证码） */
  ni_r = await ni_LoginWithCaptcha('24002120421', 'admin123456');
  const ni_Token = ni_r.body.data && ni_r.body.data.token;
  ni_Expect('POST /api/user/login 登录', ni_r.body.code === 0 && !!ni_Token,
    'token 长度 ' + (ni_Token ? ni_Token.length : 0));

  /* 11. 错误密码 */
  ni_r = await ni_LoginWithCaptcha('24002120421', 'wrongpass');
  ni_Expect('错误密码被拒', ni_r.body.code !== 0, ni_r.body.message);

  /* 12. 当前用户 */
  ni_r = await ni_Call('GET', '/api/user/profile', null, ni_Token);
  ni_Expect('GET /api/user/profile 需 token', ni_r.body.code === 0 && ni_r.body.data.nickname === '倪紫微',
    ni_r.body.data && ni_r.body.data.nickname);

  /* 11. 订阅列表 */
  ni_r = await ni_Call('GET', '/api/user/subscriptions', null, ni_Token);
  ni_Expect('GET /api/user/subscriptions', ni_r.body.code === 0 && Array.isArray(ni_r.body.data),
    (ni_r.body.data && ni_r.body.data.length) + ' 条订阅');

  /* 12. 统计 */
  ni_r = await ni_Call('GET', '/api/admin/stat/overview', null, ni_Token);
  ni_Expect('GET /api/admin/stat/overview 统计',
    ni_r.body.code === 0 && ni_r.body.data.byPodcast.length > 0 && ni_r.body.data.byCategory.length > 0,
    '单集 ' + (ni_r.body.data && ni_r.body.data.summary && ni_r.body.data.summary.total) + ' 条');

  /* 13. 后台三实体列表 */
  for (const ni_Entity of ['podcasts', 'episodes', 'users']) {
    ni_r = await ni_Call('GET', '/api/admin/' + ni_Entity + '?page=1&size=2', null, ni_Token);
    ni_Expect('GET /api/admin/' + ni_Entity + ' 列表', ni_r.body.code === 0 && ni_r.body.data.list.length > 0,
      'total=' + (ni_r.body.data && ni_r.body.data.total));
  }

  /* 14. 后台搜索 + 分页 */
  ni_r = await ni_Call('GET', '/api/admin/podcasts?kw=' + encodeURIComponent('科技') + '&page=1&size=1', null, ni_Token);
  ni_Expect('后台搜索 + 分页', ni_r.body.code === 0 && ni_r.body.data.list.length === 1,
    '关键词「科技」命中 ' + (ni_r.body.data && ni_r.body.data.total));

  /* 14.1 后台单集章节字段 */
  ni_r = await ni_Call('POST', '/api/admin/episodes', {
    title: '章节字段自测单集', podcastId: 'podcast-01',
    chapters: '[{"time":120,"title":"开场"}]'
  }, ni_Token);
  const ni_NewEpId = ni_r.body.data && ni_r.body.data.id;
  ni_Expect('新增单集可写章节', ni_r.body.code === 0 && !!ni_NewEpId);
  ni_r = await ni_Call('GET', '/api/admin/episodes?kw=' + encodeURIComponent('章节字段自测'), null, ni_Token);
  const ni_EpRow = ni_r.body.data && ni_r.body.data.list && ni_r.body.data.list[0];
  ni_Expect('后台章节按数组返回',
    !!(ni_EpRow && Array.isArray(ni_EpRow.chapters) && ni_EpRow.chapters[0].title === '开场'));
  ni_r = await ni_Call('PUT', '/api/admin/episodes/' + ni_NewEpId, {
    chapters: '[{"time":60,"title":"新章节"}]'
  }, ni_Token);
  ni_Expect('修改单集章节', ni_r.body.code === 0);
  ni_r = await ni_Call('GET', '/api/episodes/' + ni_NewEpId);
  ni_Expect('前台详情读取章节',
    ni_r.body.code === 0 && Array.isArray(ni_r.body.data.chapters) && ni_r.body.data.chapters[0].title === '新章节');
  ni_r = await ni_Call('PUT', '/api/admin/episodes/' + ni_NewEpId, { chapters: 'not-json' }, ni_Token);
  ni_Expect('非法章节被拒绝', ni_r.body.code !== 0);
  ni_r = await ni_Call('DELETE', '/api/admin/episodes/' + ni_NewEpId, null, ni_Token);
  ni_Expect('删除章节自测单集', ni_r.body.code === 0);

  /* 15. 新增播客 */
  ni_r = await ni_Call('POST', '/api/admin/podcasts', {
    name: '接口自测播客', cover: '../images/cover-01.svg',
    description: '这条由 api-test.js 创建，用于验证新增接口', host: '测试主播',
    subscriberCount: 100, episodeCount: 1, updateFrequency: '每周更新'
  }, ni_Token);
  ni_Expect('POST /api/admin/podcasts 新增', ni_r.body.code === 0, ni_r.body.message);
  /* 新增接口返回 data.id，后续修改/删除都用它，避免误删种子数据 */
  const ni_NewId = ni_r.body.data && ni_r.body.data.id;
  if (!ni_NewId) throw new Error('新增播客未返回 data.id，无法继续自测');

  /* 16. 修改 */
  ni_r = await ni_Call('PUT', '/api/admin/podcasts/' + ni_NewId, { name: '接口自测播客（已改名）' }, ni_Token);
  ni_Expect('PUT /api/admin/podcasts/:id 修改', ni_r.body.code === 0, ni_r.body.message);

  /* 17. 修改后校验 */
  ni_r = await ni_Call('GET', '/api/podcasts/' + ni_NewId);
  ni_Expect('修改生效', ni_r.body.code === 0 && ni_r.body.data.podcast.name.indexOf('已改名') > -1,
    ni_r.body.data && ni_r.body.data.podcast && ni_r.body.data.podcast.name);

  /* 18. 删除 */
  ni_r = await ni_Call('DELETE', '/api/admin/podcasts/' + ni_NewId, null, ni_Token);
  ni_Expect('DELETE /api/admin/podcasts/:id 删除', ni_r.body.code === 0, ni_r.body.message);

  /* 19. 删除后确认 */
  ni_r = await ni_Call('GET', '/api/podcasts/' + ni_NewId);
  ni_Expect('删除后详情返回 404', ni_r.status === 404 || ni_r.body.code === 404, 'code=' + ni_r.body.code);

  /* 20. 注册（需验证码） */
  const ni_TestUser = 'testuser' + Date.now().toString().slice(-6);
  /* 手机号同样随机：ni_phone 带 UNIQUE 约束，写死会导致脚本第二次运行必然失败 */
  const ni_TestPhone = '138' + String(Date.now()).slice(-8);
  let ni_RegCap = await ni_GetCaptcha();
  ni_r = await ni_Call('POST', '/api/user/register', {
    username: ni_TestUser, password: 'test123456', nickname: '自测用户',
    email: ni_TestUser + '@example.com', phone: ni_TestPhone,
    captchaId: ni_RegCap.captchaId, captcha: ni_RegCap.captcha
  });
  ni_Expect('POST /api/user/register 注册', ni_r.body.code === 0, ni_r.body.message);

  /* 21. 重复注册被拒（换新验证码，因为上一次已作废） */
  ni_RegCap = await ni_GetCaptcha();
  ni_r = await ni_Call('POST', '/api/user/register', {
    username: ni_TestUser, password: 'test123456',
    captchaId: ni_RegCap.captchaId, captcha: ni_RegCap.captcha
  });
  ni_Expect('重复用户名被拒绝', ni_r.body.code !== 0, ni_r.body.message);

  /* 22. 注册用户登录 */
  ni_r = await ni_LoginWithCaptcha(ni_TestUser, 'test123456');
  ni_Expect('新注册用户能登录', ni_r.body.code === 0, ni_r.body.message);

  /* 23. 密码哈希格式 */
  const { DatabaseSync: ni_DatabaseSync } = require('node:sqlite');
  const ni_Db = new ni_DatabaseSync(ni_path.join(__dirname, 'database', 'xiaoyuzhou.db'));
  const ni_UserRow = ni_Db.prepare('SELECT ni_password FROM ni_user WHERE ni_username = ?').get(ni_TestUser);
  ni_Db.close();
  ni_Expect('密码以 scrypt 加盐哈希存储',
    !!ni_UserRow && ni_UserRow.ni_password.startsWith('scrypt$') && ni_UserRow.ni_password !== 'test123456',
    ni_UserRow ? ni_UserRow.ni_password.slice(0, 24) + '…' : '未找到用户');

  /* 24. AI 摘要 */
  ni_r = await ni_Call('POST', '/api/ai/summary', { episodeId: 'ep-003' });
  const ni_AiSource = ni_r.body.data && ni_r.body.data.source;
  ni_Expect('POST /api/ai/summary 摘要', ni_r.body.code === 0 && ni_r.body.data.summary.length > 20,
    '来源=' + ni_AiSource + '，长度 ' + (ni_r.body.data && ni_r.body.data.summary && ni_r.body.data.summary.length));

  /* 25. 摘要来源可追溯：配了 key 就应当真的走到大模型，没配则是本地兜底
   *     这条断言的意义是把「有没有真调大模型」显式打进测试输出，
   *     避免 mock 结果被误当成真实调用写进报告。
   *     cache 也放行——库里已有摘要时接口直接返回缓存，这是设计内的短路，
   *     不代表本次会话调用了谁，真实来源由第 26 条单独验证。 */
  const ni_HasKey = !!(process.env.LLM_API_KEY || process.env.ni_LLM_API_KEY);
  ni_Expect('摘要来源符合当前配置',
    ni_AiSource === 'cache' || (ni_HasKey ? ni_AiSource === 'llm' : ni_AiSource === 'mock'),
    '当前来源=' + ni_AiSource + '，环境' + (ni_HasKey ? '已配置' : '未配置') + ' LLM_API_KEY');

  /* 26. 大模型真实调用：挑一条还没有摘要的单集，打过去看来源是不是 llm
   *     测完立刻把该字段还原成空值，不改变原有数据状态。 */
  const ni_ProbeId = 'ep-005';
  const ni_ProbeDb = new ni_DatabaseSync(ni_path.join(__dirname, 'database', 'xiaoyuzhou.db'));
  ni_ProbeDb.prepare('UPDATE ni_episode SET ni_ai_summary = \'\' WHERE ni_episode_id = ?').run(ni_ProbeId);
  ni_ProbeDb.close();

  ni_r = await ni_Call('POST', '/api/ai/summary', { episodeId: ni_ProbeId });
  const ni_ProbeSource = ni_r.body.data && ni_r.body.data.source;
  const ni_ProbeText = (ni_r.body.data && ni_r.body.data.summary) || '';

  const ni_RestoreDb = new ni_DatabaseSync(ni_path.join(__dirname, 'database', 'xiaoyuzhou.db'));
  ni_RestoreDb.prepare('UPDATE ni_episode SET ni_ai_summary = \'\' WHERE ni_episode_id = ?').run(ni_ProbeId);
  ni_RestoreDb.close();

  if (ni_HasKey) {
    ni_Expect('大模型真实调用返回 llm', ni_ProbeSource === 'llm',
      '来源=' + ni_ProbeSource + '，' + ni_ProbeText.slice(0, 30) + '…');
  } else {
    ni_Expect('未配 key 时降级为本地摘要', ni_ProbeSource === 'mock' && ni_ProbeText.length > 20,
      '来源=' + ni_ProbeSource + '（未配置 LLM_API_KEY，属预期降级）');
  }

  /* 收尾：清掉本轮注册的测试用户，避免每次运行都往库里堆垃圾数据 */
  const ni_CleanDb = new ni_DatabaseSync(ni_path.join(__dirname, 'database', 'xiaoyuzhou.db'));
  ni_CleanDb.prepare('DELETE FROM ni_user WHERE ni_username LIKE ?').run('testuser%');
  ni_CleanDb.close();

  console.log('\n===== 结果：通过 ' + ni_Pass + ' 项，失败 ' + ni_FailCount + ' 项 =====\n');
  process.exit(ni_FailCount > 0 ? 1 : 0);
}

ni_Main().catch(function (ni_Error) {
  console.error('自测脚本异常：', ni_Error);
  process.exit(2);
});
