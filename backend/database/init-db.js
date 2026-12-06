/* ================================================================
 * init-db.js —— 数据库初始化脚本
 * 项目：小宇宙 App 模仿（网页设计与开发三级项目）
 * 作者：倪紫微    学号：24002120421
 * 本次修改：2026-12-06 | 大模型：Kimi-K3.1-Pro
 * 创建时间：2026-11-29 13:35
 *
 * 作用：
 *   1. 读取 backend/database/schema.sql 建表（会先 DROP 旧表）
 *   2. 从项目 data/ 目录的 4 个 JSON 导入初始数据
 *   3. 生成 xiaoyuzhou.db 与 seed.sql（含全部 INSERT 语句，便于重建）
 *
 * 运行：
 *   node backend/database/init-db.js
 * ================================================================ */

'use strict';

const ni_fs = require('node:fs');
const ni_path = require('node:path');
const { DatabaseSync: ni_DatabaseSync } = require('node:sqlite');

const ni_ROOT = ni_path.resolve(__dirname, '..', '..');
const ni_DB_PATH = ni_path.join(__dirname, 'xiaoyuzhou.db');
const ni_SCHEMA_PATH = ni_path.join(__dirname, 'schema.sql');
const ni_SEED_PATH = ni_path.join(__dirname, 'seed.sql');
const ni_DATA_DIR = ni_path.join(ni_ROOT, 'data');

/* 读取 JSON 的 data 字段 */
function ni_ReadJson(ni_File) {
  const ni_Raw = ni_fs.readFileSync(ni_path.join(ni_DATA_DIR, ni_File), 'utf8');
  return JSON.parse(ni_Raw).data;
}

/* SQL 字符串转义（单引号翻倍） */
function ni_SqlText(ni_Value) {
  if (ni_Value === null || ni_Value === undefined) return 'NULL';
  return "'" + String(ni_Value).replace(/'/g, "''") + "'";
}

function ni_SqlInt(ni_Value) {
  const ni_Num = Number(ni_Value);
  return Number.isFinite(ni_Num) ? String(Math.trunc(ni_Num)) : '0';
}

/* 收集 seed.sql 的 INSERT 语句 */
const ni_SeedLines = [];
function ni_Seed(ni_Sql) {
  ni_SeedLines.push(ni_Sql + ';');
}

function ni_Now() {
  return new Date().toISOString().slice(0, 19);
}

/* ----------------------------------------------------------------
 * 主流程
 * ---------------------------------------------------------------- */
function ni_Main() {
  /* 1. 建库 + 建表 */
  if (ni_fs.existsSync(ni_DB_PATH)) ni_fs.unlinkSync(ni_DB_PATH);
  const ni_db = new ni_DatabaseSync(ni_DB_PATH);
  ni_db.exec(ni_fs.readFileSync(ni_SCHEMA_PATH, 'utf8'));
  console.log('[init-db] 建表完成：' + ni_DB_PATH);

  const ni_recommend = ni_ReadJson('recommend.json');
  const ni_podcasts = ni_ReadJson('podcasts.json');
  const ni_episodeData = ni_ReadJson('episodes.json');
  const ni_user = ni_ReadJson('user.json');
  const ni_CreatedAt = ni_Now();

  /* 2. 分类 */
  const ni_InsertCategory = ni_db.prepare(
    'INSERT INTO ni_category (ni_category_id, ni_category_name, ni_sort) VALUES (?, ?, ?)'
  );
  ni_recommend.categories.forEach(function (ni_Cat, ni_Idx) {
    ni_InsertCategory.run(ni_Cat.id, ni_Cat.name, ni_Idx);
    ni_Seed(
      'INSERT INTO ni_category (ni_category_id, ni_category_name, ni_sort) VALUES (' +
        ni_SqlText(ni_Cat.id) + ', ' + ni_SqlText(ni_Cat.name) + ', ' + ni_SqlInt(ni_Idx) + ')'
    );
  });
  /* 补充分类：故事 / 艺术 / 运动，使分类表达到 8 条 */
  const ni_ExtraCategories = [
    { id: 'story', name: '故事' },
    { id: 'art', name: '艺术' },
    { id: 'sports', name: '运动' }
  ];
  let ni_CatSort = ni_recommend.categories.length;
  ni_ExtraCategories.forEach(function (ni_Cat) {
    ni_InsertCategory.run(ni_Cat.id, ni_Cat.name, ni_CatSort);
    ni_Seed(
      'INSERT INTO ni_category (ni_category_id, ni_category_name, ni_sort) VALUES (' +
        ni_SqlText(ni_Cat.id) + ', ' + ni_SqlText(ni_Cat.name) + ', ' + ni_SqlInt(ni_CatSort) + ')'
    );
    ni_CatSort++;
  });
  console.log('[init-db] 分类 ' + (ni_recommend.categories.length + ni_ExtraCategories.length) + ' 条');

  /* 3. 播客 + 播客分类关联 */
  const ni_InsertPodcast = ni_db.prepare(
    'INSERT INTO ni_podcast (ni_podcast_id, ni_podcast_name, ni_cover, ni_description, ni_host, ' +
      'ni_subscriber_cnt, ni_episode_count, ni_update_frequency, ni_status, ni_created_at) ' +
      'VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)'
  );
  const ni_InsertPodCat = ni_db.prepare(
    'INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES (?, ?)'
  );

  ni_podcasts.forEach(function (ni_Pod) {
    ni_InsertPodcast.run(
      ni_Pod.id, ni_Pod.name, ni_Pod.cover, ni_Pod.description || '', ni_Pod.host || '',
      Number(ni_Pod.subscriberCount) || 0, Number(ni_Pod.episodeCount) || 0,
      ni_Pod.updateFrequency || '', ni_CreatedAt
    );
    ni_Seed(
      'INSERT INTO ni_podcast (ni_podcast_id, ni_podcast_name, ni_cover, ni_description, ni_host, ' +
        'ni_subscriber_cnt, ni_episode_count, ni_update_frequency, ni_status, ni_created_at) VALUES (' +
        ni_SqlText(ni_Pod.id) + ', ' + ni_SqlText(ni_Pod.name) + ', ' + ni_SqlText(ni_Pod.cover) + ', ' +
        ni_SqlText(ni_Pod.description || '') + ', ' + ni_SqlText(ni_Pod.host || '') + ', ' +
        ni_SqlInt(ni_Pod.subscriberCount) + ', ' + ni_SqlInt(ni_Pod.episodeCount) + ', ' +
        ni_SqlText(ni_Pod.updateFrequency || '') + ', 1, ' + ni_SqlText(ni_CreatedAt) + ')'
    );

    (ni_Pod.categoryIds || []).forEach(function (ni_CatId) {
      ni_InsertPodCat.run(ni_Pod.id, ni_CatId);
      ni_Seed(
        'INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES (' +
          ni_SqlText(ni_Pod.id) + ', ' + ni_SqlText(ni_CatId) + ')'
      );
    });
  });
  console.log('[init-db] 播客 ' + ni_podcasts.length + ' 条');

  /* 4. 单集 + 评论 */
  const ni_InsertEpisode = ni_db.prepare(
    'INSERT INTO ni_episode (ni_episode_id, ni_podcast_id, ni_title, ni_podcast_name, ni_cover, ' +
      'ni_author, ni_duration, ni_play_count, ni_comment_count, ni_like_count, ni_publish_time, ' +
      'ni_description, ni_chapters, ni_status, ni_ai_summary, ni_created_at) ' +
      'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const ni_InsertComment = ni_db.prepare(
    'INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ' +
      'ni_like_count, ni_status, ni_created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)'
  );

  /* 初始审核状态：仅 ep-009 待审、ep-010 驳回，其余全部通过，与运行库一致 */
  const ni_StatusOf = function (ni_Id) {
    if (ni_Id === 'ep-009') return 'pending';
    if (ni_Id === 'ep-010') return 'reject';
    return 'pass';
  };

  let ni_CommentCount = 0;
  ni_episodeData.list.forEach(function (ni_Ep, ni_Idx) {
    const ni_Status = ni_StatusOf(ni_Ep.id);
    const ni_ChaptersJson = JSON.stringify(ni_Ep.chapters || []);
    ni_InsertEpisode.run(
      ni_Ep.id, ni_Ep.podcastId, ni_Ep.title, ni_Ep.podcastName, ni_Ep.cover,
      ni_Ep.author || '', Number(ni_Ep.duration) || 0, Number(ni_Ep.playCount) || 0,
      Number(ni_Ep.commentCount) || 0, Number(ni_Ep.likeCount) || 0,
      ni_Ep.publishTime, ni_Ep.description || '', ni_ChaptersJson, ni_Status, '', ni_CreatedAt
    );
    ni_Seed(
      'INSERT INTO ni_episode (ni_episode_id, ni_podcast_id, ni_title, ni_podcast_name, ni_cover, ' +
        'ni_author, ni_duration, ni_play_count, ni_comment_count, ni_like_count, ni_publish_time, ' +
        'ni_description, ni_chapters, ni_status, ni_ai_summary, ni_created_at) VALUES (' +
        ni_SqlText(ni_Ep.id) + ', ' + ni_SqlText(ni_Ep.podcastId) + ', ' + ni_SqlText(ni_Ep.title) + ', ' +
        ni_SqlText(ni_Ep.podcastName) + ', ' + ni_SqlText(ni_Ep.cover) + ', ' + ni_SqlText(ni_Ep.author || '') + ', ' +
        ni_SqlInt(ni_Ep.duration) + ', ' + ni_SqlInt(ni_Ep.playCount) + ', ' + ni_SqlInt(ni_Ep.commentCount) + ', ' +
        ni_SqlInt(ni_Ep.likeCount) + ', ' + ni_SqlText(ni_Ep.publishTime) + ', ' +
        ni_SqlText(ni_Ep.description || '') + ', ' + ni_SqlText(ni_ChaptersJson) + ', ' +
        ni_SqlText(ni_Status) + ', NULL, ' + ni_SqlText(ni_CreatedAt) + ')'
    );

    (ni_Ep.comments || []).forEach(function (ni_Cmt) {
      ni_InsertComment.run(
        ni_Cmt.id, ni_Ep.id, ni_Cmt.userName, ni_Cmt.avatar || '',
        ni_Cmt.content, Number(ni_Cmt.likeCount) || 0, ni_Cmt.createTime
      );
      ni_Seed(
        'INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ' +
          'ni_like_count, ni_status, ni_created_at) VALUES (' +
          ni_SqlText(ni_Cmt.id) + ', ' + ni_SqlText(ni_Ep.id) + ', ' + ni_SqlText(ni_Cmt.userName) + ', ' +
          ni_SqlText(ni_Cmt.avatar || '') + ', ' + ni_SqlText(ni_Cmt.content) + ', ' +
          ni_SqlInt(ni_Cmt.likeCount) + ', 1, ' + ni_SqlText(ni_Cmt.createTime) + ')'
      );
      ni_CommentCount++;
    });
  });
  console.log('[init-db] 单集 ' + ni_episodeData.list.length + ' 条，评论 ' + ni_CommentCount + ' 条');

  /* 5. 用户（两个：管理员 + 演示普通用户）
   *    密码均为 scrypt 加盐哈希，明文分别是 admin123456 / demo123456 */
  const ni_InsertUser = ni_db.prepare(
    'INSERT INTO ni_user (ni_username, ni_password, ni_nickname, ni_email, ni_phone, ni_avatar, ' +
      'ni_signature, ni_role, ni_listen_count, ni_favorite_cnt, ni_follow_count, ni_status, ni_created_at) ' +
      'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)'
  );

  const ni_Users = [
    {
      username: '24002120421',
      nickname: ni_user.nickname,
      avatar: ni_user.avatar,
      signature: ni_user.signature,
      role: 'admin',
      listen: ni_user.listenCount,
      favorite: ni_user.favoriteCount,
      follow: ni_user.followCount,
      email: '24002120421@example.com',
      phone: '13800000000'
    },
    {
      username: 'demo',
      nickname: '演示听众',
      avatar: '../images/avatar-01.svg',
      signature: '随便听听',
      role: 'user',
      listen: 120,
      favorite: 8,
      follow: 3,
      email: 'demo@example.com',
      phone: '13900000000'
    },
    { username: 'chenmo', nickname: '陈默', avatar: '../images/avatar-02.svg', signature: '记录城市的声音', role: 'user', listen: 860, favorite: 21, follow: 12, email: 'chenmo@example.com', phone: '13700000001' },
    { username: 'liuyang', nickname: '刘洋', avatar: '../images/avatar-03.svg', signature: '商业观察者', role: 'user', listen: 1520, favorite: 34, follow: 18, email: 'liuyang@example.com', phone: '13700000002' },
    { username: 'wangxin', nickname: '王欣', avatar: '../images/avatar-04.svg', signature: '在书里散步', role: 'user', listen: 640, favorite: 15, follow: 9, email: 'wangxin@example.com', phone: '13700000003' },
    { username: 'zhaolei', nickname: '赵磊', avatar: '../images/avatar-05.svg', signature: '代码与咖啡', role: 'user', listen: 2130, favorite: 47, follow: 26, email: 'zhaolei@example.com', phone: '13700000004' },
    { username: 'sunyu', nickname: '孙雨', avatar: '../images/avatar-06.svg', signature: '生活需要一点甜', role: 'user', listen: 430, favorite: 11, follow: 7, email: 'sunyu@example.com', phone: '13700000005' },
    { username: 'zhoulan', nickname: '周岚', avatar: '../images/avatar-07.svg', signature: '设计即表达', role: 'user', listen: 990, favorite: 28, follow: 14, email: 'zhoulan@example.com', phone: '13700000006' }
  ];

  /* 占位哈希，稍后由 create-user.js 的同款函数覆盖（此处直接内联生成） */
  const ni_crypto = require('node:crypto');
  function ni_HashPassword(ni_Plain) {
    const ni_Salt = ni_crypto.randomBytes(16).toString('hex');
    const ni_Hash = ni_crypto.scryptSync(ni_Plain, ni_Salt, 32).toString('hex');
    return 'scrypt$' + ni_Salt + '$' + ni_Hash;
  }

  ni_Users.forEach(function (ni_U) {
    const ni_Plain = ni_U.username === 'demo' ? 'demo123456' : (ni_U.username === '24002120421' ? 'admin123456' : 'test123456');
    const ni_Hashed = ni_HashPassword(ni_Plain);
    ni_InsertUser.run(
      ni_U.username, ni_Hashed, ni_U.nickname, ni_U.email, ni_U.phone,
      ni_U.avatar, ni_U.signature, ni_U.role, ni_U.listen, ni_U.favorite, ni_U.follow, ni_CreatedAt
    );
    ni_Seed(
      'INSERT INTO ni_user (ni_username, ni_password, ni_nickname, ni_email, ni_phone, ni_avatar, ' +
        'ni_signature, ni_role, ni_listen_count, ni_favorite_cnt, ni_follow_count, ni_status, ni_created_at) VALUES (' +
        ni_SqlText(ni_U.username) + ', ' + ni_SqlText(ni_Hashed) + ', ' + ni_SqlText(ni_U.nickname) + ', ' +
        ni_SqlText(ni_U.email) + ', ' + ni_SqlText(ni_U.phone) + ', ' + ni_SqlText(ni_U.avatar) + ', ' +
        ni_SqlText(ni_U.signature) + ', ' + ni_SqlText(ni_U.role) + ', ' +
        ni_SqlInt(ni_U.listen) + ', ' + ni_SqlInt(ni_U.favorite) + ', ' + ni_SqlInt(ni_U.follow) + ', 1, ' +
        ni_SqlText(ni_CreatedAt) + ')'
    );
  });
  console.log('[init-db] 用户 ' + ni_Users.length + ' 条（admin: 24002120421 / admin123456，user: demo / demo123456，其余测试用户密码均为 test123456）');

  /* 6. 演示订阅：8 条，覆盖管理员、演示用户与 4 位普通用户 */
  const ni_SubPairs = [
    ['24002120421', 'podcast-01'], ['24002120421', 'podcast-02'],
    ['demo', 'podcast-01'], ['demo', 'podcast-06'],
    ['chenmo', 'podcast-03'], ['liuyang', 'podcast-05'],
    ['wangxin', 'podcast-08'], ['zhaolei', 'podcast-12']
  ];
  const ni_InsertSub = ni_db.prepare(
    'INSERT INTO ni_subscription (ni_user_id, ni_podcast_id, ni_created_at) VALUES (?, ?, ?)'
  );
  const ni_FindUser = ni_db.prepare('SELECT ni_user_id FROM ni_user WHERE ni_username = ?');
  ni_SubPairs.forEach(function (ni_Pair) {
    const ni_Uid = ni_FindUser.get(ni_Pair[0]).ni_user_id;
    ni_InsertSub.run(ni_Uid, ni_Pair[1], ni_CreatedAt);
    ni_Seed(
      'INSERT INTO ni_subscription (ni_user_id, ni_podcast_id, ni_created_at) VALUES (' +
        ni_SqlInt(ni_Uid) + ', ' + ni_SqlText(ni_Pair[1]) + ', ' + ni_SqlText(ni_CreatedAt) + ')'
    );
  });

  /* 6.5 知识库：8 篇文档与对应切片，供 RAG 检索演示（向量由上传流程按需生成） */
  const ni_KbDocs = [
    ['客服知识库.txt', '小宇宙客服知识库\n\n一、会员价格：小宇宙会员分为月卡 18 元、季卡 48 元、年卡 168 元。年卡最划算，折合每月 14 元。\n\n二、退款规则：购买后 7 天内未使用会员权益，可以申请全额退款；超过 7 天按剩余天数折算退款。\n\n三、下载限制：会员每月最多可离线下载 200 期节目，下载内容仅在会员有效期内可播放。\n\n四、发票：单笔订单满 100 元可申请电子发票，在「我的-订单」页面提交申请，3 个工作日内开具。\n\n五、客服时间：人工客服在线时间为每天 9:00 至 21:00，其他时间可以留言。'],
    ['新手使用指南.txt', '小宇宙新手使用指南\n\n一、发现节目：首页「为你推荐」按收听兴趣给出节目，「编辑精选」每天更新三期。\n\n二、搜索：支持按单集标题、播客名称与主播搜索，搜索历史保存在本机，可随时清空。\n\n三、播放：点击单集进入播放页，支持拖动进度、切换倍速与查看章节。\n\n四、订阅：登录后点击播客详情页的「订阅」按钮，更新会出现在「我的订阅」。\n\n五、个人中心：可查看收听时长、收藏数与关注数，并切换深色主题。'],
    ['播放与下载说明.txt', '播放与下载说明\n\n一、倍速：支持 0.5、0.75、1.0、1.25、1.5、2.0 倍速，选择后全局记住。\n\n二、进度：播放进度保存在本机，再次进入同一单集可续播。\n\n三、迷你播放条：任意页面底部都可控制播放暂停，点击标题进入详情。\n\n四、下载：会员每月最多离线下载 200 期节目，下载内容仅在会员有效期内可播放。\n\n五、省流：移动网络下建议先下载再收听，避免长时间播放产生流量费用。'],
    ['订阅与提醒规则.txt', '订阅与更新提醒规则\n\n一、订阅数量：普通用户最多订阅 500 档播客，会员不受限制。\n\n二、更新提醒：订阅的播客更新时，会在「我的订阅」顶部显示红点。\n\n三、取消订阅：再次点击「已订阅」即可取消，历史收听记录不会删除。\n\n四、同步：登录状态下订阅记录保存在服务器，换设备登录后自动同步。\n\n五、未登录：订阅仅保存在本机缓存，清除浏览器数据后会丢失。'],
    ['播客投稿与审核.txt', '播客投稿与审核规则\n\n一、投稿入口：后台管理页可新增播客与单集，需填写名称、主播、分类与简介。\n\n二、审核状态：单集分为待审、通过、驳回三种状态，前台只展示已通过内容。\n\n三、审核时效：工作日 24 小时内完成审核，节假日顺延。\n\n四、驳回处理：驳回会记录原因，修改后可重新提交。\n\n五、版权：投稿内容须为原创或已取得授权，禁止搬运他人节目。'],
    ['评论与社区规范.txt', '评论与社区规范\n\n一、评论内容：请围绕节目讨论，禁止广告、辱骂与人身攻击。\n\n二、审核：评论先发布后审核，违规评论会被隐藏。\n\n三、点赞：点赞数用于排序，同一账号重复点赞只计一次。\n\n四、删除：本人评论可删除，删除后不可恢复。\n\n五、举报：发现违规内容可联系客服，核实后 24 小时内处理。'],
    ['账号与隐私安全.txt', '账号与隐私安全说明\n\n一、注册：用户名为 4 到 20 位字母数字或下划线，密码至少 6 位。\n\n二、验证码：登录与注册需完成图形验证码，连续输错五次后必须重新验证。\n\n三、密码存储：服务端使用 scrypt 加盐哈希，任何情况下不保存明文密码。\n\n四、登录态：token 有效期 7 天，过期后需重新登录。\n\n五、隐私：收听记录与搜索历史仅用于推荐，不出售给第三方。'],
    ['推荐机制说明.txt', '推荐机制说明\n\n一、推荐依据：综合收听时长、订阅关系、点赞与评论行为计算兴趣。\n\n二、冷启动：新用户默认展示编辑精选与热门播客。\n\n三、多样性：同一档播客在一屏推荐中最多出现一次。\n\n四、更新频率：推荐结果每小时重算一次。\n\n五、关闭个性化：可在个人中心关闭个性化推荐，关闭后按热度排序。']
  ];
  const ni_InsDoc = ni_db.prepare(
    "INSERT INTO ni_kb_doc (ni_doc_name, ni_file_type, ni_file_size, ni_status, ni_chunk_cnt, ni_char_cnt, ni_uploader, ni_created_at) VALUES (?, 'txt', ?, 'ready', 1, ?, '24002120421', ?)"
  );
  const ni_InsChunk = ni_db.prepare(
    'INSERT INTO ni_kb_chunk (ni_doc_id, ni_chunk_index, ni_content, ni_embedding, ni_created_at) VALUES (?, 0, ?, NULL, ?)'
  );
  ni_KbDocs.forEach(function (ni_Doc) {
    const ni_Res = ni_InsDoc.run(ni_Doc[0], Buffer.byteLength(ni_Doc[1]), ni_Doc[1].length, ni_CreatedAt);
    const ni_DocId = Number(ni_Res.lastInsertRowid);
    ni_InsChunk.run(ni_DocId, ni_Doc[1], ni_CreatedAt);
    ni_Seed(
      "INSERT INTO ni_kb_doc (ni_doc_name, ni_file_type, ni_file_size, ni_status, ni_chunk_cnt, ni_char_cnt, ni_uploader, ni_created_at) VALUES (" +
        ni_SqlText(ni_Doc[0]) + ", 'txt', " + ni_SqlInt(Buffer.byteLength(ni_Doc[1])) + ", 'ready', 1, " +
        ni_SqlInt(ni_Doc[1].length) + ", '24002120421', " + ni_SqlText(ni_CreatedAt) + ')'
    );
    ni_Seed(
      'INSERT INTO ni_kb_chunk (ni_doc_id, ni_chunk_index, ni_content, ni_embedding, ni_created_at) VALUES (' +
        ni_SqlInt(ni_DocId) + ', 0, ' + ni_SqlText(ni_Doc[1]) + ', NULL, ' + ni_SqlText(ni_CreatedAt) + ')'
    );
  });
  console.log('[init-db] 知识库文档 ' + ni_KbDocs.length + ' 篇，切片 ' + ni_KbDocs.length + ' 条');

  /* 7. 写出 seed.sql */
  const ni_Header = [
    '-- ================================================================',
    '-- seed.sql —— 测试数据（由 init-db.js 自动生成，勿手工编辑）',
    '-- 作者：倪紫微    学号：24002120421',
    '-- 生成时间：' + ni_Now(),
    '-- 用法：先执行 schema.sql 建表，再执行本文件灌入数据',
    '-- ================================================================',
    ''
  ].join('\n');
  ni_fs.writeFileSync(ni_SEED_PATH, ni_Header + ni_SeedLines.join('\n') + '\n', 'utf8');
  console.log('[init-db] seed.sql 已生成：' + ni_SEED_PATH);

  /* 8. 结果校验 */
  const ni_Tables = ['ni_user', 'ni_category', 'ni_podcast', 'ni_podcast_category', 'ni_episode', 'ni_comment', 'ni_subscription', 'ni_kb_doc', 'ni_kb_chunk'];
  ni_Tables.forEach(function (ni_Tbl) {
    const ni_Row = ni_db.prepare('SELECT COUNT(*) AS ni_c FROM ' + ni_Tbl).get();
    console.log('  ' + ni_Tbl + ': ' + ni_Row.ni_c + ' 行');
  });

  ni_db.close();
  console.log('[init-db] 完成');
}

ni_Main();
