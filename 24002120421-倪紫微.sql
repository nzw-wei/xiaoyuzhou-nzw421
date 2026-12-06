-- ============================================================
-- 小宇宙 App 模仿 · 数据库导出（SQLite）
-- 作者：倪紫微    学号：24002120421
-- 导出时间：2026-12-06    路径 A（Node.js + Express + SQLite）
-- 本次修改：2026-12-06 | 大模型：Kimi-K3.1-Pro
-- 数据量：ni_user 8 / ni_category 8 / ni_podcast 15 / ni_podcast_category 22 / ni_episode 20 / ni_comment 34 / ni_subscription 8 / ni_kb_doc 8 / ni_kb_chunk 8
-- 使用方式：SQLite 3.25+ / Node.js node:sqlite 直接执行本文件即可重建全部表与数据
-- 所有表名、字段名、索引名统一以 ni_ 前缀（姓「倪」拼音 ni + 下划线）
-- ============================================================

PRAGMA foreign_keys = OFF;

-- 一、删除旧表（按依赖倒序）
DROP TABLE IF EXISTS ni_kb_chunk;
DROP TABLE IF EXISTS ni_kb_doc;
DROP TABLE IF EXISTS ni_subscription;
DROP TABLE IF EXISTS ni_comment;
DROP TABLE IF EXISTS ni_episode;
DROP TABLE IF EXISTS ni_podcast_category;
DROP TABLE IF EXISTS ni_podcast;
DROP TABLE IF EXISTS ni_category;
DROP TABLE IF EXISTS ni_user;

-- 二、建表与索引

-- 表：ni_user（8 行）
CREATE TABLE "ni_user" (
  "ni_user_id"      INTEGER PRIMARY KEY AUTOINCREMENT,
  "ni_username"     TEXT    NOT NULL UNIQUE,          -- 登录名（学号或邮箱前缀）
  "ni_password"     TEXT    NOT NULL,                 -- scrypt 加盐哈希，格式 scrypt$salt$hash
  "ni_nickname"     TEXT    NOT NULL,
  "ni_email"        TEXT    UNIQUE,
  "ni_phone"        TEXT    UNIQUE,
  "ni_avatar"       TEXT    NOT NULL DEFAULT '../images/avatar-user.svg',
  "ni_signature"    TEXT    DEFAULT '',
  "ni_role"         TEXT    NOT NULL DEFAULT 'user',  -- user / admin
  "ni_listen_count" INTEGER NOT NULL DEFAULT 0,
  "ni_favorite_cnt" INTEGER NOT NULL DEFAULT 0,
  "ni_follow_count" INTEGER NOT NULL DEFAULT 0,
  "ni_status"       INTEGER NOT NULL DEFAULT 1,       -- 1 正常 0 禁用
  "ni_created_at"   TEXT    NOT NULL
);
CREATE INDEX idx_ni_user_username ON "ni_user" ("ni_username");

-- 表：ni_category（8 行）
CREATE TABLE "ni_category" (
  "ni_category_id"   TEXT PRIMARY KEY,                -- 如 tech / business
  "ni_category_name" TEXT NOT NULL,
  "ni_sort"          INTEGER NOT NULL DEFAULT 0
);

-- 表：ni_podcast（15 行）
CREATE TABLE "ni_podcast" (
  "ni_podcast_id"      TEXT PRIMARY KEY,              -- 如 podcast-01
  "ni_podcast_name"    TEXT    NOT NULL,
  "ni_cover"           TEXT    NOT NULL,
  "ni_description"     TEXT    DEFAULT '',
  "ni_host"            TEXT    DEFAULT '',
  "ni_subscriber_cnt"  INTEGER NOT NULL DEFAULT 0,
  "ni_episode_count"   INTEGER NOT NULL DEFAULT 0,
  "ni_update_frequency" TEXT   DEFAULT '',
  "ni_status"          INTEGER NOT NULL DEFAULT 1,
  "ni_created_at"      TEXT    NOT NULL
);

-- 表：ni_podcast_category（22 行）
CREATE TABLE "ni_podcast_category" (
  "ni_podcast_id"  TEXT NOT NULL REFERENCES "ni_podcast" ("ni_podcast_id") ON DELETE CASCADE,
  "ni_category_id" TEXT NOT NULL REFERENCES "ni_category" ("ni_category_id") ON DELETE CASCADE,
  PRIMARY KEY ("ni_podcast_id", "ni_category_id")
);

-- 表：ni_episode（20 行）
CREATE TABLE "ni_episode" (
  "ni_episode_id"     TEXT PRIMARY KEY,               -- 如 ep-001
  "ni_podcast_id"     TEXT    NOT NULL REFERENCES "ni_podcast" ("ni_podcast_id") ON DELETE CASCADE,
  "ni_title"          TEXT    NOT NULL,
  "ni_podcast_name"   TEXT    NOT NULL,               -- 冗余存储，便于列表直出
  "ni_cover"          TEXT    NOT NULL,
  "ni_author"         TEXT    DEFAULT '',
  "ni_duration"       INTEGER NOT NULL DEFAULT 0,     -- 秒
  "ni_play_count"     INTEGER NOT NULL DEFAULT 0,
  "ni_comment_count"  INTEGER NOT NULL DEFAULT 0,
  "ni_like_count"     INTEGER NOT NULL DEFAULT 0,
  "ni_publish_time"   TEXT    NOT NULL,
  "ni_description"    TEXT    DEFAULT '',
  "ni_chapters"       TEXT    DEFAULT '[]',           -- JSON 数组 [{time,title}]
  "ni_status"         TEXT    NOT NULL DEFAULT 'pass', -- pending 待审 / pass 通过 / reject 驳回
  "ni_ai_summary"     TEXT    DEFAULT '',             -- LLM 生成摘要（可空）
  "ni_created_at"     TEXT    NOT NULL
);
CREATE INDEX idx_ni_episode_podcast ON "ni_episode" ("ni_podcast_id");
CREATE INDEX idx_ni_episode_status  ON "ni_episode" ("ni_status");
CREATE INDEX idx_ni_episode_publish ON "ni_episode" ("ni_publish_time");

-- 表：ni_comment（34 行）
CREATE TABLE "ni_comment" (
  "ni_comment_id"   TEXT PRIMARY KEY,
  "ni_episode_id"   TEXT    NOT NULL REFERENCES "ni_episode" ("ni_episode_id") ON DELETE CASCADE,
  "ni_user_name"    TEXT    NOT NULL,
  "ni_avatar"       TEXT    DEFAULT '',
  "ni_content"      TEXT    NOT NULL,
  "ni_like_count"   INTEGER NOT NULL DEFAULT 0,
  "ni_status"       INTEGER NOT NULL DEFAULT 1,
  "ni_created_at"   TEXT    NOT NULL
);
CREATE INDEX idx_ni_comment_episode ON "ni_comment" ("ni_episode_id");

-- 表：ni_subscription（8 行）
CREATE TABLE "ni_subscription" (
  "ni_sub_id"      INTEGER PRIMARY KEY AUTOINCREMENT,
  "ni_user_id"     INTEGER NOT NULL REFERENCES "ni_user" ("ni_user_id") ON DELETE CASCADE,
  "ni_podcast_id"  TEXT    NOT NULL REFERENCES "ni_podcast" ("ni_podcast_id") ON DELETE CASCADE,
  "ni_created_at"  TEXT    NOT NULL,
  UNIQUE ("ni_user_id", "ni_podcast_id")
);

-- 表：ni_kb_doc（8 行）
CREATE TABLE "ni_kb_doc" (  "ni_doc_id"     INTEGER PRIMARY KEY AUTOINCREMENT,  "ni_doc_name"   TEXT    NOT NULL,  "ni_file_type"  TEXT    NOT NULL,  "ni_file_size"  INTEGER NOT NULL DEFAULT 0,  "ni_status"     TEXT    NOT NULL DEFAULT 'ready',  "ni_chunk_cnt"  INTEGER NOT NULL DEFAULT 0,  "ni_char_cnt"   INTEGER NOT NULL DEFAULT 0,  "ni_uploader"   TEXT    DEFAULT '',  "ni_created_at" TEXT    NOT NULL);

-- 表：ni_kb_chunk（8 行）
CREATE TABLE "ni_kb_chunk" (  "ni_chunk_id"    INTEGER PRIMARY KEY AUTOINCREMENT,  "ni_doc_id"      INTEGER NOT NULL REFERENCES "ni_kb_doc" ("ni_doc_id") ON DELETE CASCADE,  "ni_chunk_index" INTEGER NOT NULL,  "ni_content"     TEXT    NOT NULL,  "ni_embedding"   TEXT,  "ni_created_at"  TEXT    NOT NULL);
CREATE INDEX idx_ni_kb_chunk_doc ON "ni_kb_chunk" ("ni_doc_id");

-- 三、测试数据

-- ni_user：8 行
INSERT INTO ni_user (ni_user_id, ni_username, ni_password, ni_nickname, ni_email, ni_phone, ni_avatar, ni_signature, ni_role, ni_listen_count, ni_favorite_cnt, ni_follow_count, ni_status, ni_created_at) VALUES (1, '24002120421', 'scrypt$f6ac3215e74e465d47bbd15cc9963927$caa106e28e84090401e72c4b38c97129396ad3556852210214d1eff28df821fe', '倪紫微', '24002120421@example.com', '13800000000', '../images/avatar-user.svg', '用耳朵丈量世界的宽度', 'admin', 3862, 128, 46, 1, '2026-12-06T05:31:21');
INSERT INTO ni_user (ni_user_id, ni_username, ni_password, ni_nickname, ni_email, ni_phone, ni_avatar, ni_signature, ni_role, ni_listen_count, ni_favorite_cnt, ni_follow_count, ni_status, ni_created_at) VALUES (2, 'demo', 'scrypt$ce4b55bae6c644a7a4bc310b1a5cd095$da786878903c81e492deb57458a97455f70102d39a61245e969fe3d41887f83c', '演示听众', 'demo@example.com', '13900000000', '../images/avatar-01.svg', '随便听听', 'user', 120, 8, 3, 1, '2026-12-06T05:31:21');
INSERT INTO ni_user (ni_user_id, ni_username, ni_password, ni_nickname, ni_email, ni_phone, ni_avatar, ni_signature, ni_role, ni_listen_count, ni_favorite_cnt, ni_follow_count, ni_status, ni_created_at) VALUES (3, 'chenmo', 'scrypt$afc7173af3fbdb2d565223c416e2a95a$3fe6cbd0171011493cf32538ed14def3a7e88c8b0d6c029f6c42ced502358941', '陈默', 'chenmo@example.com', '13700000001', '../images/avatar-02.svg', '记录城市的声音', 'user', 860, 21, 12, 1, '2026-12-06T05:31:21');
INSERT INTO ni_user (ni_user_id, ni_username, ni_password, ni_nickname, ni_email, ni_phone, ni_avatar, ni_signature, ni_role, ni_listen_count, ni_favorite_cnt, ni_follow_count, ni_status, ni_created_at) VALUES (4, 'liuyang', 'scrypt$c30fff3ba2ae2688c8e11c26a002ce3b$01a80547d8796361a2faad1a75d50b27d45a58a99c260bf408c64a2e23cd43f9', '刘洋', 'liuyang@example.com', '13700000002', '../images/avatar-03.svg', '商业观察者', 'user', 1520, 34, 18, 1, '2026-12-06T05:31:21');
INSERT INTO ni_user (ni_user_id, ni_username, ni_password, ni_nickname, ni_email, ni_phone, ni_avatar, ni_signature, ni_role, ni_listen_count, ni_favorite_cnt, ni_follow_count, ni_status, ni_created_at) VALUES (5, 'wangxin', 'scrypt$c1a290a394c467a6ce535b7bf5285641$b29e9d1c2c0962fdcddfa99e4661495420faff488fe5655b9f3db5c2293a8739', '王欣', 'wangxin@example.com', '13700000003', '../images/avatar-04.svg', '在书里散步', 'user', 640, 15, 9, 1, '2026-12-06T05:31:21');
INSERT INTO ni_user (ni_user_id, ni_username, ni_password, ni_nickname, ni_email, ni_phone, ni_avatar, ni_signature, ni_role, ni_listen_count, ni_favorite_cnt, ni_follow_count, ni_status, ni_created_at) VALUES (6, 'zhaolei', 'scrypt$a0f461712abb94992343fd85004ddb76$0c46f7a1db73837745989a49169627aef29800cec9fe9537f64d1c5771010913', '赵磊', 'zhaolei@example.com', '13700000004', '../images/avatar-05.svg', '代码与咖啡', 'user', 2130, 47, 26, 1, '2026-12-06T05:31:21');
INSERT INTO ni_user (ni_user_id, ni_username, ni_password, ni_nickname, ni_email, ni_phone, ni_avatar, ni_signature, ni_role, ni_listen_count, ni_favorite_cnt, ni_follow_count, ni_status, ni_created_at) VALUES (7, 'sunyu', 'scrypt$611a802160b566edb5a1d7e6e33be504$4df13a1d6d56dd5e6f2de796400907184a57798ae35453fef6fe0100ce236b57', '孙雨', 'sunyu@example.com', '13700000005', '../images/avatar-06.svg', '生活需要一点甜', 'user', 430, 11, 7, 1, '2026-12-06T05:31:21');
INSERT INTO ni_user (ni_user_id, ni_username, ni_password, ni_nickname, ni_email, ni_phone, ni_avatar, ni_signature, ni_role, ni_listen_count, ni_favorite_cnt, ni_follow_count, ni_status, ni_created_at) VALUES (8, 'zhoulan', 'scrypt$df84ea8798bffade9df8f32604a8d8e1$0127615afe36396d70aab2b69a4584180f065931372bea559b2de297e890add4', '周岚', 'zhoulan@example.com', '13700000006', '../images/avatar-07.svg', '设计即表达', 'user', 990, 28, 14, 1, '2026-12-06T05:31:21');

-- ni_category：8 行
INSERT INTO ni_category (ni_category_id, ni_category_name, ni_sort) VALUES ('tech', '科技', 0);
INSERT INTO ni_category (ni_category_id, ni_category_name, ni_sort) VALUES ('business', '商业', 1);
INSERT INTO ni_category (ni_category_id, ni_category_name, ni_sort) VALUES ('culture', '人文', 2);
INSERT INTO ni_category (ni_category_id, ni_category_name, ni_sort) VALUES ('life', '生活', 3);
INSERT INTO ni_category (ni_category_id, ni_category_name, ni_sort) VALUES ('design', '设计', 4);
INSERT INTO ni_category (ni_category_id, ni_category_name, ni_sort) VALUES ('story', '故事', 5);
INSERT INTO ni_category (ni_category_id, ni_category_name, ni_sort) VALUES ('art', '艺术', 6);
INSERT INTO ni_category (ni_category_id, ni_category_name, ni_sort) VALUES ('sports', '运动', 7);

-- ni_podcast：15 行
INSERT INTO ni_podcast (ni_podcast_id, ni_podcast_name, ni_cover, ni_description, ni_host, ni_subscriber_cnt, ni_episode_count, ni_update_frequency, ni_status, ni_created_at) VALUES ('podcast-01', '科技早知道', '../images/cover-01.svg', '聚焦全球科技前沿动态，每周解读人工智能、芯片、互联网等领域的重要事件，帮助听众用更短的时间理解技术如何改变商业与生活。', '李知远', 486200, 328, '每周二、周四更新', 1, '2026-12-06T05:31:21');
INSERT INTO ni_podcast (ni_podcast_id, ni_podcast_name, ni_cover, ni_description, ni_host, ni_subscriber_cnt, ni_episode_count, ni_update_frequency, ni_status, ni_created_at) VALUES ('podcast-02', '商业内幕档案', '../images/cover-02.svg', '深挖企业兴衰背后的真实故事，从财务数据、组织架构到创始团队的决策逻辑，还原商业世界的运行规律。', '陈思齐', 312800, 186, '每周一更新', 1, '2026-12-06T05:31:21');
INSERT INTO ni_podcast (ni_podcast_id, ni_podcast_name, ni_cover, ni_description, ni_host, ni_subscriber_cnt, ni_episode_count, ni_update_frequency, ni_status, ni_created_at) VALUES ('podcast-03', '人文夜读', '../images/cover-03.svg', '在夜晚为你读一段值得反复咀嚼的文字，涵盖文学、历史、哲学与艺术，让思考成为睡前的仪式。', '苏念安', 205400, 412, '每晚 22:00 更新', 1, '2026-12-06T05:31:21');
INSERT INTO ni_podcast (ni_podcast_id, ni_podcast_name, ni_cover, ni_description, ni_host, ni_subscriber_cnt, ni_episode_count, ni_update_frequency, ni_status, ni_created_at) VALUES ('podcast-04', '生活实验室', '../images/cover-04.svg', '用科学方法解决日常生活问题：怎么睡得更香、如何高效学习、为什么总是忍不住刷手机，答案都在这里。', '周砚辞', 178900, 156, '每双周五更新', 1, '2026-12-06T05:31:21');
INSERT INTO ni_podcast (ni_podcast_id, ni_podcast_name, ni_cover, ni_description, ni_host, ni_subscriber_cnt, ni_episode_count, ni_update_frequency, ni_status, ni_created_at) VALUES ('podcast-05', '设计观察者', '../images/cover-05.svg', '从产品设计、视觉表达到用户体验，聊聊那些让人觉得好用到感动的设计背后究竟发生了什么。', '林予墨', 142300, 98, '每周三更新', 1, '2026-12-06T05:31:21');
INSERT INTO ni_podcast (ni_podcast_id, ni_podcast_name, ni_cover, ni_description, ni_host, ni_subscriber_cnt, ni_episode_count, ni_update_frequency, ni_status, ni_created_at) VALUES ('podcast-06', '高情商沟通术', '../images/cover-art-01.svg', '拆解真实对话场景里的沟通技巧，把「会说话」变成可以练习的方法。', '沟通研究所', 86400, 154, '每周三更新', 1, '2026-12-06T05:31:21');
INSERT INTO ni_podcast (ni_podcast_id, ni_podcast_name, ni_cover, ni_description, ni_host, ni_subscriber_cnt, ni_episode_count, ni_update_frequency, ni_status, ni_created_at) VALUES ('podcast-07', '睡个好觉 FM | 正念声音疗', '../images/cover-art-02.svg', '用正念冥想与白噪音陪你入睡，十分钟进入深度睡眠。', '晚安电台', 112000, 96, '每晚 21:30 更新', 1, '2026-12-06T05:31:21');
INSERT INTO ni_podcast (ni_podcast_id, ni_podcast_name, ni_cover, ni_description, ni_host, ni_subscriber_cnt, ni_episode_count, ni_update_frequency, ni_status, ni_created_at) VALUES ('podcast-08', '听 TED 学演讲', '../images/cover-art-03.svg', '每天精听一段 TED 演讲，跟着母语者练表达、练听力。', 'TED 学习小组', 46300, 215, '每日更新', 1, '2026-12-06T05:31:21');
INSERT INTO ni_podcast (ni_podcast_id, ni_podcast_name, ni_cover, ni_description, ni_host, ni_subscriber_cnt, ni_episode_count, ni_update_frequency, ni_status, ni_created_at) VALUES ('podcast-09', '体制内', '../images/cover-art-04.svg', '小职员们的聊天局，聊聊体制内的真实工作与生活。', '小职员们', 57300, 196, '每周更新', 1, '2026-12-06T05:31:21');
INSERT INTO ni_podcast (ni_podcast_id, ni_podcast_name, ni_cover, ni_description, ni_host, ni_subscriber_cnt, ni_episode_count, ni_update_frequency, ni_status, ni_created_at) VALUES ('podcast-10', '河童打扰了！', '../images/cover-art-05.svg', '关于旅行、铁道与生活方式的闲聊节目。', '河童', 32800, 52, '双周更新', 1, '2026-12-06T05:31:21');
INSERT INTO ni_podcast (ni_podcast_id, ni_podcast_name, ni_cover, ni_description, ni_host, ni_subscriber_cnt, ni_episode_count, ni_update_frequency, ni_status, ni_created_at) VALUES ('podcast-11', '两只蜜蜂', '../images/cover-art-06.svg', '两个爱吃的人聊食物、聊城市，也聊食物背后的故事。', '蜜蜂组合', 24600, 121, '每周四更新', 1, '2026-12-06T05:31:21');
INSERT INTO ni_podcast (ni_podcast_id, ni_podcast_name, ni_cover, ni_description, ni_host, ni_subscriber_cnt, ni_episode_count, ni_update_frequency, ni_status, ni_created_at) VALUES ('podcast-12', '40 转弯', '../images/cover-art-07.svg', '四十岁前后的人生转弯处，聊聊自我与选择。', '转弯编辑部', 8900, 18, '每周一更新', 1, '2026-12-06T05:31:21');
INSERT INTO ni_podcast (ni_podcast_id, ni_podcast_name, ni_cover, ni_description, ni_host, ni_subscriber_cnt, ni_episode_count, ni_update_frequency, ni_status, ni_created_at) VALUES ('podcast-13', '晓蕾的情绪世界', '../images/cover-art-08.svg', '陪你看清情绪背后的课题，练习与自己相处。', '晓蕾', 15600, 30, '每周五更新', 1, '2026-12-06T05:31:21');
INSERT INTO ni_podcast (ni_podcast_id, ni_podcast_name, ni_cover, ni_description, ni_host, ni_subscriber_cnt, ni_episode_count, ni_update_frequency, ni_status, ni_created_at) VALUES ('podcast-14', '硅谷比邻星', '../images/cover-art-09.svg', '与一线从业者聊大模型、推理与 AI 产品落地。', '比邻星', 41200, 64, '每周二更新', 1, '2026-12-06T05:31:21');
INSERT INTO ni_podcast (ni_podcast_id, ni_podcast_name, ni_cover, ni_description, ni_host, ni_subscriber_cnt, ni_episode_count, ni_update_frequency, ni_status, ni_created_at) VALUES ('podcast-15', '自我进化论', '../images/cover-art-10.svg', '关于自我成长与高敏感人格的对谈节目。', '自我进化论', 128000, 88, '每周日更新', 1, '2026-12-06T05:31:21');

-- ni_podcast_category：22 行
INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES ('podcast-01', 'tech');
INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES ('podcast-01', 'business');
INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES ('podcast-02', 'business');
INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES ('podcast-03', 'culture');
INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES ('podcast-03', 'life');
INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES ('podcast-04', 'life');
INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES ('podcast-04', 'tech');
INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES ('podcast-05', 'design');
INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES ('podcast-05', 'tech');
INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES ('podcast-06', 'business');
INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES ('podcast-06', 'culture');
INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES ('podcast-07', 'life');
INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES ('podcast-08', 'culture');
INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES ('podcast-09', 'business');
INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES ('podcast-10', 'culture');
INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES ('podcast-10', 'life');
INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES ('podcast-11', 'life');
INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES ('podcast-12', 'life');
INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES ('podcast-13', 'life');
INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES ('podcast-14', 'tech');
INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES ('podcast-15', 'life');
INSERT INTO ni_podcast_category (ni_podcast_id, ni_category_id) VALUES ('podcast-15', 'culture');

-- ni_episode：20 行
INSERT INTO ni_episode (ni_episode_id, ni_podcast_id, ni_title, ni_podcast_name, ni_cover, ni_author, ni_duration, ni_play_count, ni_comment_count, ni_like_count, ni_publish_time, ni_description, ni_chapters, ni_status, ni_ai_summary, ni_created_at) VALUES ('ep-001', 'podcast-01', 'AI 大模型如何重塑内容产业：从生产到分发的全链路重构', '科技早知道', '../images/cover-01.svg', '李知远', 3245, 128600, 342, 2860, '2026-09-28T08:30:00', '本期我们邀请到两位在内容平台工作多年的从业者，聊聊大模型进入内容生产环节之后，究竟改变了什么。

讨论从最基础的问题开始：当生成成本趋近于零，内容的价值锚点会转移到哪里？平台的分发逻辑是否需要重写？以及对于个人创作者来说，还有哪些护城河是无法被自动化的。

本期时间轴：
01. 大模型进入内容生产的三个阶段
02. 成本下降之后，什么变得更贵了
03. 推荐算法与生成内容的关系
04. 创作者如何建立不可替代性
05. 未来三年的可能走向', '[{"time":0,"title":"开场与嘉宾介绍"},{"time":245,"title":"大模型进入内容生产的三个阶段"},{"time":890,"title":"成本下降之后什么变得更贵"},{"time":1560,"title":"推荐算法与生成内容的博弈"},{"time":2280,"title":"创作者如何建立护城河"},{"time":2960,"title":"未来三年的可能走向"}]', 'pass', '', '2026-12-06T05:31:21');
INSERT INTO ni_episode (ni_episode_id, ni_podcast_id, ni_title, ni_podcast_name, ni_cover, ni_author, ni_duration, ni_play_count, ni_comment_count, ni_like_count, ni_publish_time, ni_description, ni_chapters, ni_status, ni_ai_summary, ni_created_at) VALUES ('ep-002', 'podcast-01', '芯片战争的下一站：算力、封装与地缘政治', '科技早知道', '../images/cover-01.svg', '李知远', 2870, 96200, 218, 1930, '2026-09-24T08:30:00', '从先进制程到先进封装，芯片行业的竞争焦点正在发生位移。本期我们梳理这条产业链上的关键节点，以及这些变化对普通消费者意味着什么。

本期时间轴：
01. 制程微缩的物理极限
02. 先进封装为何成为新战场
03. 算力租赁市场的兴起
04. 对终端产品价格的影响', '[{"time":0,"title":"开场：一颗芯片的旅程"},{"time":320,"title":"制程微缩的物理极限"},{"time":980,"title":"先进封装成为新战场"},{"time":1720,"title":"算力租赁市场的兴起"},{"time":2380,"title":"对终端价格的影响"}]', 'pass', '', '2026-12-06T05:31:21');
INSERT INTO ni_episode (ni_episode_id, ni_podcast_id, ni_title, ni_podcast_name, ni_cover, ni_author, ni_duration, ni_play_count, ni_comment_count, ni_like_count, ni_publish_time, ni_description, ni_chapters, ni_status, ni_ai_summary, ni_created_at) VALUES ('ep-003', 'podcast-02', '一家公司从巅峰到破产的三年：决策链条上的七个失误', '商业内幕档案', '../images/cover-02.svg', '陈思齐', 4180, 156800, 486, 4120, '2026-09-22T18:00:00', '这是一家曾经估值超过百亿的公司，三年时间从行业第一走到清算。本期我们按时间线还原它每一个关键决策点，试图回答一个问题：它是被外部环境击垮的，还是自己走错了路。

本期时间轴：
01. 巅峰时刻的隐忧
02. 第一次战略摇摆
03. 组织膨胀与内耗
04. 现金流的真相
05. 最后一次自救
06. 复盘：七个失误
07. 给创业者的启示', '[{"time":0,"title":"开场：一份清算公告"},{"time":385,"title":"巅峰时刻的隐忧"},{"time":1020,"title":"第一次战略摇摆"},{"time":1680,"title":"组织膨胀与内耗"},{"time":2340,"title":"现金流的真相"},{"time":3020,"title":"最后一次自救"},{"time":3560,"title":"复盘：七个失误"},{"time":3940,"title":"给创业者的启示"}]', 'pass', '一家百亿公司三年内从行业第一走向清算，根本原因不在外部环境，而在自身决策链条。战略摇摆、组织膨胀、现金流失控等七个环环相扣的失误，暴露出管理层在关键节点上反复误判。创业者的真正护城河，不是规模，而是清醒的自我审视与纠错能力。', '2026-12-06T05:31:21');
INSERT INTO ni_episode (ni_episode_id, ni_podcast_id, ni_title, ni_podcast_name, ni_cover, ni_author, ni_duration, ni_play_count, ni_comment_count, ni_like_count, ni_publish_time, ni_description, ni_chapters, ni_status, ni_ai_summary, ni_created_at) VALUES ('ep-004', 'podcast-02', '小团队如何做出大产品：三个人维护千万级用户的秘密', '商业内幕档案', '../images/cover-02.svg', '陈思齐', 3120, 88400, 176, 1520, '2026-09-15T18:00:00', '本期对话一支只有三名核心成员的产品团队，他们的产品服务了超过一千万用户。我们聊了聊极致小团队如何做取舍、如何避免过度工程，以及为什么他们的版本更新速度反而更快。

本期时间轴：
01. 三个人如何分工
02. 什么功能坚决不做
03. 技术选型的克制原则
04. 用户反馈的处理机制', '[{"time":0,"title":"开场：三个人的公司"},{"time":290,"title":"如何分工与协作"},{"time":940,"title":"坚持不做的功能"},{"time":1680,"title":"技术选型的克制原则"},{"time":2450,"title":"用户反馈机制"}]', 'pass', '', '2026-12-06T05:31:21');
INSERT INTO ni_episode (ni_episode_id, ni_podcast_id, ni_title, ni_podcast_name, ni_cover, ni_author, ni_duration, ni_play_count, ni_comment_count, ni_like_count, ni_publish_time, ni_description, ni_chapters, ni_status, ni_ai_summary, ni_created_at) VALUES ('ep-005', 'podcast-04', '为什么我们总是难以入睡：睡眠科学的三条实用建议', '生活实验室', '../images/cover-04.svg', '周砚辞', 2460, 142600, 398, 3240, '2026-09-26T20:00:00', '本期我们从睡眠科学的研究出发，聊聊为什么现代人越来越难入睡，以及哪些方法真的有效、哪些只是心理安慰。

本期时间轴：
01. 睡眠的结构与周期
02. 蓝光到底影响多大
03. 咖啡因的代谢时间
04. 三个可以立刻尝试的调整', '[{"time":0,"title":"开场：一个失眠的夜晚"},{"time":210,"title":"睡眠的结构与周期"},{"time":760,"title":"蓝光的影响有多大"},{"time":1340,"title":"咖啡因的代谢时间"},{"time":1880,"title":"三个立刻能用的建议"}]', 'pass', '', '2026-12-06T05:31:21');
INSERT INTO ni_episode (ni_episode_id, ni_podcast_id, ni_title, ni_podcast_name, ni_cover, ni_author, ni_duration, ni_play_count, ni_comment_count, ni_like_count, ni_publish_time, ni_description, ni_chapters, ni_status, ni_ai_summary, ni_created_at) VALUES ('ep-006', 'podcast-04', '高效学习的错觉：为什么笔记做得越多，忘得越快', '生活实验室', '../images/cover-04.svg', '周砚辞', 2780, 118200, 312, 2680, '2026-09-19T20:00:00', '整理笔记、划线、反复阅读，这些看起来非常努力的学习方式，为什么效果往往不如预期？本期我们用认知科学的实验证据，聊聊真正有效的学习方法。

本期时间轴：
01. 流畅性错觉
02. 主动回忆的价值
03. 间隔重复的实践
04. 如何设计自己的学习流程', '[{"time":0,"title":"开场：一个努力的学生"},{"time":260,"title":"流畅性错觉"},{"time":880,"title":"主动回忆的价值"},{"time":1560,"title":"间隔重复的实践"},{"time":2180,"title":"设计自己的学习流程"}]', 'pass', '', '2026-12-06T05:31:21');
INSERT INTO ni_episode (ni_episode_id, ni_podcast_id, ni_title, ni_podcast_name, ni_cover, ni_author, ni_duration, ni_play_count, ni_comment_count, ni_like_count, ni_publish_time, ni_description, ni_chapters, ni_status, ni_ai_summary, ni_created_at) VALUES ('ep-007', 'podcast-05', '好设计是如何解决真实问题的：从手柄到 App 的可用性思考', '设计观察者', '../images/cover-05.svg', '林予墨', 2640, 76500, 168, 1480, '2026-09-25T12:00:00', '设计的好坏往往体现在细节里。本期我们从几个经典产品的交互细节出发，聊聊什么叫真正的可用性设计，以及如何判断一个设计是在解决问题还是在制造问题。

本期时间轴：
01. 可用性的五个层次
02. 手柄设计的启示
03. App 中的常见反模式
04. 如何做设计评审', '[{"time":0,"title":"开场：一个想不明白的按钮"},{"time":240,"title":"可用性的五个层次"},{"time":840,"title":"手柄设计的启示"},{"time":1420,"title":"App 中的常见反模式"},{"time":2080,"title":"如何做设计评审"}]', 'pass', '', '2026-12-06T05:31:21');
INSERT INTO ni_episode (ni_episode_id, ni_podcast_id, ni_title, ni_podcast_name, ni_cover, ni_author, ni_duration, ni_play_count, ni_comment_count, ni_like_count, ni_publish_time, ni_description, ni_chapters, ni_status, ni_ai_summary, ni_created_at) VALUES ('ep-008', 'podcast-05', '色彩心理学：为什么红色让人冲动，蓝色让人信任', '设计观察者', '../images/cover-05.svg', '林予墨', 2280, 68200, 142, 1260, '2026-09-18T12:00:00', '颜色不只是审美问题，它直接影响用户的判断与行为。本期我们聊聊色彩在界面设计中的心理作用，以及电商、金融、社交等不同场景下的用色逻辑。

本期时间轴：
01. 色彩的心理联想
02. 电商为什么爱用红色
03. 金融产品的蓝色偏好
04. 配色的常见误区', '[{"time":0,"title":"开场：一个按钮的颜色"},{"time":200,"title":"色彩的心理联想"},{"time":720,"title":"电商为什么爱用红色"},{"time":1260,"title":"金融产品的蓝色偏好"},{"time":1800,"title":"配色的常见误区"}]', 'pass', '', '2026-12-06T05:31:21');
INSERT INTO ni_episode (ni_episode_id, ni_podcast_id, ni_title, ni_podcast_name, ni_cover, ni_author, ni_duration, ni_play_count, ni_comment_count, ni_like_count, ni_publish_time, ni_description, ni_chapters, ni_status, ni_ai_summary, ni_created_at) VALUES ('ep-009', 'podcast-03', '夜读：我们为什么需要无用之书', '人文夜读', '../images/cover-03.svg', '苏念安', 1980, 92400, 268, 2180, '2026-09-27T22:00:00', '今晚我们来读几段关于阅读的文字。在一个强调效率与回报的时代，那些看似无用的阅读，究竟给我们带来了什么。

本期时间轴：
01. 开场：一本读不完的书
02. 无用之用
03. 阅读作为对话
04. 睡前推荐书单', '[{"time":0,"title":"开场：一本读不完的书"},{"time":380,"title":"无用之用"},{"time":980,"title":"阅读作为对话"},{"time":1520,"title":"睡前推荐书单"}]', 'pending', '', '2026-12-06T05:31:21');
INSERT INTO ni_episode (ni_episode_id, ni_podcast_id, ni_title, ni_podcast_name, ni_cover, ni_author, ni_duration, ni_play_count, ni_comment_count, ni_like_count, ni_publish_time, ni_description, ni_chapters, ni_status, ni_ai_summary, ni_created_at) VALUES ('ep-010', 'podcast-03', '城市漫步：在熟悉的街道上重新发现陌生感', '人文夜读', '../images/cover-03.svg', '苏念安', 2160, 74200, 186, 1620, '2026-09-20T22:00:00', '本期我们来聊聊城市漫步这件事。当我们放慢速度，用观察代替赶路，那些每天经过的街道会呈现出完全不同的样子。

本期时间轴：
01. 开场：一条走了十年的路
02. 观察的方式
03. 城市中的细节
04. 漫步的实践建议', '[{"time":0,"title":"开场：一条走了十年的路"},{"time":320,"title":"观察的方式"},{"time":940,"title":"城市中的细节"},{"time":1560,"title":"漫步的实践建议"}]', 'reject', '', '2026-12-06T05:31:21');
INSERT INTO ni_episode (ni_episode_id, ni_podcast_id, ni_title, ni_podcast_name, ni_cover, ni_author, ni_duration, ni_play_count, ni_comment_count, ni_like_count, ni_publish_time, ni_description, ni_chapters, ni_status, ni_ai_summary, ni_created_at) VALUES ('ep-101', 'podcast-06', 'No.154 如何与任何人相处都落落大方？', '高情商沟通术', '../images/cover-art-01.svg', '沟通研究所', 3600, 52000, 99, 1280, '2026-11-30T09:00:00', '这一期聊聊社交场合里的紧张感从哪来，以及怎么把「落落大方」拆成可以练习的小动作。', '[{"time":0,"title":"开场"},{"time":600,"title":"紧张的来源"},{"time":1800,"title":"可以练习的三个动作"}]', 'pass', '', '2026-12-06T05:31:21');
INSERT INTO ni_episode (ni_episode_id, ni_podcast_id, ni_title, ni_podcast_name, ni_cover, ni_author, ni_duration, ni_play_count, ni_comment_count, ni_like_count, ni_publish_time, ni_description, ni_chapters, ni_status, ni_ai_summary, ni_created_at) VALUES ('ep-102', 'podcast-07', 'EP01 | 十分钟助眠冥想，进入深度睡眠', '睡个好觉 FM | 正念声音疗', '../images/cover-art-02.svg', '晚安电台', 600, 88000, 320, 2400, '2026-11-28T22:00:00', '戴上耳机，跟着呼吸引导放松身体，十分钟慢慢进入睡眠。', '[{"time":0,"title":"调整姿势"},{"time":120,"title":"身体扫描"},{"time":420,"title":"进入睡眠"}]', 'pass', '', '2026-12-06T05:31:21');
INSERT INTO ni_episode (ni_episode_id, ni_podcast_id, ni_title, ni_podcast_name, ni_cover, ni_author, ni_duration, ni_play_count, ni_comment_count, ni_like_count, ni_publish_time, ni_description, ni_chapters, ni_status, ni_ai_summary, ni_created_at) VALUES ('ep-103', 'podcast-08', 'TED 每日精听 day15：女孩要勇敢而不必完美', '听 TED 学演讲', '../images/cover-art-03.svg', 'TED 学习小组', 900, 41000, 88, 960, '2026-11-27T08:00:00', '今天的精听材料来自一场关于「勇敢」的演讲，逐句跟读，练听力也练表达。', '[{"time":0,"title":"原声播放"},{"time":300,"title":"逐句精讲"},{"time":720,"title":"跟读练习"}]', 'pass', '', '2026-12-06T05:31:21');
INSERT INTO ni_episode (ni_episode_id, ni_podcast_id, ni_title, ni_podcast_name, ni_cover, ni_author, ni_duration, ni_play_count, ni_comment_count, ni_like_count, ni_publish_time, ni_description, ni_chapters, ni_status, ni_ai_summary, ni_created_at) VALUES ('ep-104', 'podcast-09', 'Vol.196 上这个班，有意义的工作只有 20%，但够我撑下去了', '体制内', '../images/cover-art-04.svg', '小职员们', 3300, 18030, 101, 620, '2026-11-26T08:00:00', '两个小职员聊聊体制内工作的意义感：那些琐碎、重复，以及偶尔让人撑下去的时刻。', '[{"time":0,"title":"开场"},{"time":900,"title":"20% 的意义"},{"time":2400,"title":"怎么撑下去"}]', 'pass', '', '2026-12-06T05:31:21');
INSERT INTO ni_episode (ni_episode_id, ni_podcast_id, ni_title, ni_podcast_name, ni_cover, ni_author, ni_duration, ni_play_count, ni_comment_count, ni_like_count, ni_publish_time, ni_description, ni_chapters, ni_status, ni_ai_summary, ni_created_at) VALUES ('ep-105', 'podcast-10', 'Vol.50 JR：把铁路运输变为一种生活方式', '河童打扰了！', '../images/cover-art-05.svg', '河童', 3000, 7149, 122, 310, '2026-11-24T08:00:00', '从一张车票开始，聊聊铁道旅行如何变成一种生活方式。', '[{"time":0,"title":"开场"},{"time":800,"title":"车站里的音乐"},{"time":2000,"title":"下一站福冈"}]', 'pass', '', '2026-12-06T05:31:21');
INSERT INTO ni_episode (ni_episode_id, ni_podcast_id, ni_title, ni_podcast_name, ni_cover, ni_author, ni_duration, ni_play_count, ni_comment_count, ni_like_count, ni_publish_time, ni_description, ni_chapters, ni_status, ni_ai_summary, ni_created_at) VALUES ('ep-106', 'podcast-11', 'Vol.121 你嫌下水脏，我却吃着香—聊聊内脏美食。', '两只蜜蜂', '../images/cover-art-06.svg', '蜜蜂组合', 2700, 6150, 147, 280, '2026-11-22T08:00:00', '从青岛苦肠聊到各地内脏美食，聊聊那些被误解的味道。', '[{"time":0,"title":"开场"},{"time":700,"title":"青岛苦肠"},{"time":1800,"title":"各地的内脏吃法"}]', 'pass', '', '2026-12-06T05:31:21');
INSERT INTO ni_episode (ni_episode_id, ni_podcast_id, ni_title, ni_podcast_name, ni_cover, ni_author, ni_duration, ni_play_count, ni_comment_count, ni_like_count, ni_publish_time, ni_description, ni_chapters, ni_status, ni_ai_summary, ni_created_at) VALUES ('ep-107', 'podcast-12', '爱自己，让自己喘一口气', '40 转弯', '../images/cover-art-07.svg', '转弯编辑部', 1500, 3200, 12, 88, '2026-11-20T08:00:00', '四十岁转弯之后，先学会让自己喘一口气。', '[{"time":0,"title":"开场"},{"time":500,"title":"转弯的那一年"}]', 'pass', '', '2026-12-06T05:31:21');
INSERT INTO ni_episode (ni_episode_id, ni_podcast_id, ni_title, ni_podcast_name, ni_cover, ni_author, ni_duration, ni_play_count, ni_comment_count, ni_like_count, ni_publish_time, ni_description, ni_chapters, ni_status, ni_ai_summary, ni_created_at) VALUES ('ep-108', 'podcast-13', '030 生命反复出现的课题如何穿越？', '晓蕾的情绪世界', '../images/cover-art-08.svg', '晓蕾', 2400, 2100, 8, 54, '2026-12-01T08:00:00', '那些反复出现的课题，可能是在提醒你换一种方式回应。', '[{"time":0,"title":"开场"},{"time":700,"title":"反复出现的课题"}]', 'pass', '', '2026-12-06T05:31:21');
INSERT INTO ni_episode (ni_episode_id, ni_podcast_id, ni_title, ni_podcast_name, ni_cover, ni_author, ni_duration, ni_play_count, ni_comment_count, ni_like_count, ni_publish_time, ni_description, ni_chapters, ni_status, ni_ai_summary, ni_created_at) VALUES ('ep-109', 'podcast-14', '田渊栋 孟醒 大模型从推理到行动', '硅谷比邻星', '../images/cover-art-09.svg', '比邻星', 3600, 5400, 23, 130, '2026-12-01T08:00:00', '两位一线研究者聊聊大模型从推理能力到真实行动的路径。', '[{"time":0,"title":"开场"},{"time":900,"title":"推理能力的边界"},{"time":2400,"title":"从推理到行动"}]', 'pass', '', '2026-12-06T05:31:21');
INSERT INTO ni_episode (ni_episode_id, ni_podcast_id, ni_title, ni_podcast_name, ni_cover, ni_author, ni_duration, ni_play_count, ni_comment_count, ni_like_count, ni_publish_time, ni_description, ni_chapters, ni_status, ni_ai_summary, ni_created_at) VALUES ('ep-110', 'podcast-15', 'No.16：高敏感人群如何与自己相处', '自我进化论', '../images/cover-art-10.svg', '自我进化论', 2489, 41000, 210, 1500, '2026-11-18T08:00:00', '高敏感不是缺点，关键在于如何与自己的感受相处。', '[{"time":0,"title":"开场"},{"time":800,"title":"高敏感的表现"},{"time":1800,"title":"与自己相处"}]', 'pass', '', '2026-12-06T05:31:21');

-- ni_comment：34 行
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-001-01', 'ep-001', '山与海', '../images/avatar-01.svg', '关于内容价值锚点转移的那段说得太好了，生成成本下降之后，判断力反而成了稀缺资源。', 128, 1, '2026-09-28T10:12:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-001-02', 'ep-001', 'Chen_说点啥', '../images/avatar-02.svg', '第 22 分钟那段关于平台分发逻辑的分析很有启发，之前从没想过这个角度。', 86, 1, '2026-09-28T14:35:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-001-03', 'ep-001', '深夜听众', '../images/avatar-03.svg', '听完了，准备再听一遍，做笔记。感谢主播请到这么实在的嘉宾。', 54, 1, '2026-09-29T23:08:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-001-04', 'ep-001', '理性派小张', '../images/avatar-04.svg', '嘉宾的观点比较克制，没有一味鼓吹，这点很难得。', 41, 1, '2026-09-30T09:20:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-002-01', 'ep-002', '硬件爱好者', '../images/avatar-05.svg', '封装那段讲得很清楚，之前一直搞不懂为什么大家都往这个方向走。', 76, 1, '2026-09-24T12:40:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-002-02', 'ep-002', 'Rita', '../images/avatar-06.svg', '希望后面能专门做一期算力租赁的商业模式分析。', 32, 1, '2026-09-25T08:15:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-003-01', 'ep-003', '创业者老王', '../images/avatar-07.svg', '作为正在创业的人，听到现金流那段后背发凉。太真实了。', 342, 1, '2026-09-22T21:30:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-003-02', 'ep-003', 'Momo', '../images/avatar-08.svg', '七个失误的总结非常系统，建议做成图文版。', 168, 1, '2026-09-23T09:45:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-003-03', 'ep-003', '理性派小张', '../images/avatar-04.svg', '组织膨胀那部分，感觉很多公司都在重复同样的剧本。', 97, 1, '2026-09-23T16:20:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-004-01', 'ep-004', '前端小李', '../images/avatar-09.svg', '技术选型克制那段深有同感，我们团队就是被过度设计拖累的。', 88, 1, '2026-09-15T22:10:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-004-02', 'ep-004', '独立开发者', '../images/avatar-01.svg', '听完想把自己的项目砍掉一半功能。', 65, 1, '2026-09-16T11:05:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-005-01', 'ep-005', '失眠三年', '../images/avatar-03.svg', '咖啡因代谢时间那次让我震惊，原来下午三点那杯咖啡影响这么大。', 256, 1, '2026-09-26T23:40:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-005-02', 'ep-005', '早睡打卡中', '../images/avatar-10.svg', '按建议调整了一周，入睡确实快了一些，谢谢主播。', 142, 1, '2026-09-28T07:20:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-005-03', 'ep-005', 'Rita', '../images/avatar-06.svg', '希望能出一期关于午睡的专题。', 58, 1, '2026-09-28T13:15:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-006-01', 'ep-006', '考研狗', '../images/avatar-02.svg', '流畅性错觉这个词太精准了，我一直在犯这个错误。', 186, 1, '2026-09-19T22:50:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-006-02', 'ep-006', '终身学习者', '../images/avatar-05.svg', '主动回忆确实有效，配合间隔重复使用效果更好。', 94, 1, '2026-09-20T10:30:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-007-01', 'ep-007', 'UI 打工人', '../images/avatar-08.svg', '反模式那段应该打印出来贴在工位上。', 112, 1, '2026-09-25T15:20:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-007-02', 'ep-007', '产品汪汪', '../images/avatar-07.svg', '设计评审的流程很实用，准备在团队里试一试。', 67, 1, '2026-09-26T09:40:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-008-01', 'ep-008', '运营小美', '../images/avatar-06.svg', '终于明白为什么我们老板坚持要用红色按钮了。', 78, 1, '2026-09-18T18:30:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-008-02', 'ep-008', '设计师阿泽', '../images/avatar-09.svg', '配色误区那段很中肯，克制比炫技更重要。', 52, 1, '2026-09-19T11:20:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-009-01', 'ep-009', '书虫一只', '../images/avatar-04.svg', '声音太治愈了，每次睡前必听。', 154, 1, '2026-09-27T23:30:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-009-02', 'ep-009', '深夜听众', '../images/avatar-03.svg', '无用之用那段让我想起了很多年前读过的书。', 96, 1, '2026-09-28T01:15:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-010-01', 'ep-010', '城市漫游者', '../images/avatar-07.svg', '听完就去楼下走了一圈，确实看到了很多平时忽略的东西。', 118, 1, '2026-09-20T23:45:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-010-02', 'ep-010', 'Momo', '../images/avatar-08.svg', '希望能做成系列，每个城市一期。', 73, 1, '2026-09-21T10:20:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-101-01', 'ep-101', '阿柚', '../images/avatar-01.svg', '把社交拆成动作这一段太实用了。', 66, 1, '2026-11-30T12:00:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-102-01', 'ep-102', '夜猫子', '../images/avatar-02.svg', '连续听了一周，入睡快多了。', 88, 1, '2026-11-29T00:30:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-103-01', 'ep-103', 'Lily', '../images/avatar-03.svg', '每天跟着打卡，听力真的有进步。', 42, 1, '2026-11-27T10:00:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-104-01', 'ep-104', '李_Joy', '../images/avatar-04.svg', '为嘉宾的使命感点赞👍 同时想为数量占 99% 的基层公务员说句话，大多数人是既定政策的执行者……', 230, 1, '2026-11-26T11:00:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-105-01', 'ep-105', '山楂乌龙茶', '../images/avatar-05.svg', '很有趣的一期！真的没有认真留意过车站里的音乐啊！（下次福冈怎么也得安排上了！）', 96, 1, '2026-11-24T12:00:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-106-01', 'ep-106', '小弗吉', '../images/avatar-06.svg', '青岛有一种熟食叫苦肠，好像猪的某一部分很细的肠子捆在一起做的，吃起来挺有嚼头略带一点点苦味……', 118, 1, '2026-11-22T12:00:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-107-01', 'ep-107', '小满', '../images/avatar-07.svg', '听到一半就去楼下走了走。', 9, 1, '2026-11-20T10:00:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-108-01', 'ep-108', '木木', '../images/avatar-08.svg', '说到心里去了。', 6, 1, '2026-12-01T10:00:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-109-01', 'ep-109', 'Kai', '../images/avatar-09.svg', '这期信息密度很高，值得二刷。', 21, 1, '2026-12-01T12:00:00');
INSERT INTO ni_comment (ni_comment_id, ni_episode_id, ni_user_name, ni_avatar, ni_content, ni_like_count, ni_status, ni_created_at) VALUES ('cmt-110-01', 'ep-110', '小鹿', '../images/avatar-10.svg', '第一次听到有人把我的感受讲得这么清楚。', 76, 1, '2026-11-18T10:00:00');

-- ni_subscription：8 行
INSERT INTO ni_subscription (ni_sub_id, ni_user_id, ni_podcast_id, ni_created_at) VALUES (1, 1, 'podcast-01', '2026-12-06T05:31:21');
INSERT INTO ni_subscription (ni_sub_id, ni_user_id, ni_podcast_id, ni_created_at) VALUES (2, 1, 'podcast-02', '2026-12-06T05:31:21');
INSERT INTO ni_subscription (ni_sub_id, ni_user_id, ni_podcast_id, ni_created_at) VALUES (3, 2, 'podcast-01', '2026-12-06T05:31:21');
INSERT INTO ni_subscription (ni_sub_id, ni_user_id, ni_podcast_id, ni_created_at) VALUES (4, 2, 'podcast-06', '2026-12-06T05:31:21');
INSERT INTO ni_subscription (ni_sub_id, ni_user_id, ni_podcast_id, ni_created_at) VALUES (5, 3, 'podcast-03', '2026-12-06T05:31:21');
INSERT INTO ni_subscription (ni_sub_id, ni_user_id, ni_podcast_id, ni_created_at) VALUES (6, 4, 'podcast-05', '2026-12-06T05:31:21');
INSERT INTO ni_subscription (ni_sub_id, ni_user_id, ni_podcast_id, ni_created_at) VALUES (7, 5, 'podcast-08', '2026-12-06T05:31:21');
INSERT INTO ni_subscription (ni_sub_id, ni_user_id, ni_podcast_id, ni_created_at) VALUES (8, 6, 'podcast-12', '2026-12-06T05:31:21');

-- ni_kb_doc：8 行
INSERT INTO ni_kb_doc (ni_doc_id, ni_doc_name, ni_file_type, ni_file_size, ni_status, ni_chunk_cnt, ni_char_cnt, ni_uploader, ni_created_at) VALUES (1, '客服知识库.txt', 'txt', 646, 'ready', 1, 254, '24002120421', '2026-12-06T05:31:21');
INSERT INTO ni_kb_doc (ni_doc_id, ni_doc_name, ni_file_type, ni_file_size, ni_status, ni_chunk_cnt, ni_char_cnt, ni_uploader, ni_created_at) VALUES (2, '新手使用指南.txt', 'txt', 565, 'ready', 1, 195, '24002120421', '2026-12-06T05:31:21');
INSERT INTO ni_kb_doc (ni_doc_id, ni_doc_name, ni_file_type, ni_file_size, ni_status, ni_chunk_cnt, ni_char_cnt, ni_uploader, ni_created_at) VALUES (3, '播放与下载说明.txt', 'txt', 508, 'ready', 1, 194, '24002120421', '2026-12-06T05:31:21');
INSERT INTO ni_kb_doc (ni_doc_id, ni_doc_name, ni_file_type, ni_file_size, ni_status, ni_chunk_cnt, ni_char_cnt, ni_uploader, ni_created_at) VALUES (4, '订阅与提醒规则.txt', 'txt', 492, 'ready', 1, 174, '24002120421', '2026-12-06T05:31:21');
INSERT INTO ni_kb_doc (ni_doc_id, ni_doc_name, ni_file_type, ni_file_size, ni_status, ni_chunk_cnt, ni_char_cnt, ni_uploader, ni_created_at) VALUES (5, '播客投稿与审核.txt', 'txt', 485, 'ready', 1, 171, '24002120421', '2026-12-06T05:31:21');
INSERT INTO ni_kb_doc (ni_doc_id, ni_doc_name, ni_file_type, ni_file_size, ni_status, ni_chunk_cnt, ni_char_cnt, ni_uploader, ni_created_at) VALUES (6, '评论与社区规范.txt', 'txt', 407, 'ready', 1, 145, '24002120421', '2026-12-06T05:31:21');
INSERT INTO ni_kb_doc (ni_doc_id, ni_doc_name, ni_file_type, ni_file_size, ni_status, ni_chunk_cnt, ni_char_cnt, ni_uploader, ni_created_at) VALUES (7, '账号与隐私安全.txt', 'txt', 478, 'ready', 1, 184, '24002120421', '2026-12-06T05:31:21');
INSERT INTO ni_kb_doc (ni_doc_id, ni_doc_name, ni_file_type, ni_file_size, ni_status, ni_chunk_cnt, ni_char_cnt, ni_uploader, ni_created_at) VALUES (8, '推荐机制说明.txt', 'txt', 412, 'ready', 1, 144, '24002120421', '2026-12-06T05:31:21');

-- ni_kb_chunk：8 行
INSERT INTO ni_kb_chunk (ni_chunk_id, ni_doc_id, ni_chunk_index, ni_content, ni_embedding, ni_created_at) VALUES (1, 1, 0, '小宇宙客服知识库

一、会员价格：小宇宙会员分为月卡 18 元、季卡 48 元、年卡 168 元。年卡最划算，折合每月 14 元。

二、退款规则：购买后 7 天内未使用会员权益，可以申请全额退款；超过 7 天按剩余天数折算退款。

三、下载限制：会员每月最多可离线下载 200 期节目，下载内容仅在会员有效期内可播放。

四、发票：单笔订单满 100 元可申请电子发票，在「我的-订单」页面提交申请，3 个工作日内开具。

五、客服时间：人工客服在线时间为每天 9:00 至 21:00，其他时间可以留言。', NULL, '2026-12-06T05:31:21');
INSERT INTO ni_kb_chunk (ni_chunk_id, ni_doc_id, ni_chunk_index, ni_content, ni_embedding, ni_created_at) VALUES (2, 2, 0, '小宇宙新手使用指南

一、发现节目：首页「为你推荐」按收听兴趣给出节目，「编辑精选」每天更新三期。

二、搜索：支持按单集标题、播客名称与主播搜索，搜索历史保存在本机，可随时清空。

三、播放：点击单集进入播放页，支持拖动进度、切换倍速与查看章节。

四、订阅：登录后点击播客详情页的「订阅」按钮，更新会出现在「我的订阅」。

五、个人中心：可查看收听时长、收藏数与关注数，并切换深色主题。', NULL, '2026-12-06T05:31:21');
INSERT INTO ni_kb_chunk (ni_chunk_id, ni_doc_id, ni_chunk_index, ni_content, ni_embedding, ni_created_at) VALUES (3, 3, 0, '播放与下载说明

一、倍速：支持 0.5、0.75、1.0、1.25、1.5、2.0 倍速，选择后全局记住。

二、进度：播放进度保存在本机，再次进入同一单集可续播。

三、迷你播放条：任意页面底部都可控制播放暂停，点击标题进入详情。

四、下载：会员每月最多离线下载 200 期节目，下载内容仅在会员有效期内可播放。

五、省流：移动网络下建议先下载再收听，避免长时间播放产生流量费用。', NULL, '2026-12-06T05:31:21');
INSERT INTO ni_kb_chunk (ni_chunk_id, ni_doc_id, ni_chunk_index, ni_content, ni_embedding, ni_created_at) VALUES (4, 4, 0, '订阅与更新提醒规则

一、订阅数量：普通用户最多订阅 500 档播客，会员不受限制。

二、更新提醒：订阅的播客更新时，会在「我的订阅」顶部显示红点。

三、取消订阅：再次点击「已订阅」即可取消，历史收听记录不会删除。

四、同步：登录状态下订阅记录保存在服务器，换设备登录后自动同步。

五、未登录：订阅仅保存在本机缓存，清除浏览器数据后会丢失。', NULL, '2026-12-06T05:31:21');
INSERT INTO ni_kb_chunk (ni_chunk_id, ni_doc_id, ni_chunk_index, ni_content, ni_embedding, ni_created_at) VALUES (5, 5, 0, '播客投稿与审核规则

一、投稿入口：后台管理页可新增播客与单集，需填写名称、主播、分类与简介。

二、审核状态：单集分为待审、通过、驳回三种状态，前台只展示已通过内容。

三、审核时效：工作日 24 小时内完成审核，节假日顺延。

四、驳回处理：驳回会记录原因，修改后可重新提交。

五、版权：投稿内容须为原创或已取得授权，禁止搬运他人节目。', NULL, '2026-12-06T05:31:21');
INSERT INTO ni_kb_chunk (ni_chunk_id, ni_doc_id, ni_chunk_index, ni_content, ni_embedding, ni_created_at) VALUES (6, 6, 0, '评论与社区规范

一、评论内容：请围绕节目讨论，禁止广告、辱骂与人身攻击。

二、审核：评论先发布后审核，违规评论会被隐藏。

三、点赞：点赞数用于排序，同一账号重复点赞只计一次。

四、删除：本人评论可删除，删除后不可恢复。

五、举报：发现违规内容可联系客服，核实后 24 小时内处理。', NULL, '2026-12-06T05:31:21');
INSERT INTO ni_kb_chunk (ni_chunk_id, ni_doc_id, ni_chunk_index, ni_content, ni_embedding, ni_created_at) VALUES (7, 7, 0, '账号与隐私安全说明

一、注册：用户名为 4 到 20 位字母数字或下划线，密码至少 6 位。

二、验证码：登录与注册需完成图形验证码，连续输错五次后必须重新验证。

三、密码存储：服务端使用 scrypt 加盐哈希，任何情况下不保存明文密码。

四、登录态：token 有效期 7 天，过期后需重新登录。

五、隐私：收听记录与搜索历史仅用于推荐，不出售给第三方。', NULL, '2026-12-06T05:31:21');
INSERT INTO ni_kb_chunk (ni_chunk_id, ni_doc_id, ni_chunk_index, ni_content, ni_embedding, ni_created_at) VALUES (8, 8, 0, '推荐机制说明

一、推荐依据：综合收听时长、订阅关系、点赞与评论行为计算兴趣。

二、冷启动：新用户默认展示编辑精选与热门播客。

三、多样性：同一档播客在一屏推荐中最多出现一次。

四、更新频率：推荐结果每小时重算一次。

五、关闭个性化：可在个人中心关闭个性化推荐，关闭后按热度排序。', NULL, '2026-12-06T05:31:21');

PRAGMA foreign_keys = ON;
