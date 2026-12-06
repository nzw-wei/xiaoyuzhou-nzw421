-- schema.sql —— 小宇宙项目建表结构（SQLite）
-- 作者：倪紫微  学号：24002120421
-- 本次修改：2026-12-06 | 大模型：Kimi-K3.1-Pro
-- 用法：sqlite3 new.db < schema.sql，或由 init-db.js 自动执行

DROP TABLE IF EXISTS ni_kb_chunk;
DROP TABLE IF EXISTS ni_kb_doc;
DROP TABLE IF EXISTS ni_subscription;
DROP TABLE IF EXISTS ni_comment;
DROP TABLE IF EXISTS ni_episode;
DROP TABLE IF EXISTS ni_podcast_category;
DROP TABLE IF EXISTS ni_podcast;
DROP TABLE IF EXISTS ni_category;
DROP TABLE IF EXISTS ni_user;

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

CREATE TABLE "ni_category" (
  "ni_category_id"   TEXT PRIMARY KEY,                -- 如 tech / business
  "ni_category_name" TEXT NOT NULL,
  "ni_sort"          INTEGER NOT NULL DEFAULT 0
);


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


CREATE TABLE "ni_podcast_category" (
  "ni_podcast_id"  TEXT NOT NULL REFERENCES "ni_podcast" ("ni_podcast_id") ON DELETE CASCADE,
  "ni_category_id" TEXT NOT NULL REFERENCES "ni_category" ("ni_category_id") ON DELETE CASCADE,
  PRIMARY KEY ("ni_podcast_id", "ni_category_id")
);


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

CREATE TABLE "ni_subscription" (
  "ni_sub_id"      INTEGER PRIMARY KEY AUTOINCREMENT,
  "ni_user_id"     INTEGER NOT NULL REFERENCES "ni_user" ("ni_user_id") ON DELETE CASCADE,
  "ni_podcast_id"  TEXT    NOT NULL REFERENCES "ni_podcast" ("ni_podcast_id") ON DELETE CASCADE,
  "ni_created_at"  TEXT    NOT NULL,
  UNIQUE ("ni_user_id", "ni_podcast_id")
);


CREATE TABLE "ni_kb_doc" (  "ni_doc_id"     INTEGER PRIMARY KEY AUTOINCREMENT,  "ni_doc_name"   TEXT    NOT NULL,  "ni_file_type"  TEXT    NOT NULL,  "ni_file_size"  INTEGER NOT NULL DEFAULT 0,  "ni_status"     TEXT    NOT NULL DEFAULT 'ready',  "ni_chunk_cnt"  INTEGER NOT NULL DEFAULT 0,  "ni_char_cnt"   INTEGER NOT NULL DEFAULT 0,  "ni_uploader"   TEXT    DEFAULT '',  "ni_created_at" TEXT    NOT NULL);


CREATE TABLE "ni_kb_chunk" (  "ni_chunk_id"    INTEGER PRIMARY KEY AUTOINCREMENT,  "ni_doc_id"      INTEGER NOT NULL REFERENCES "ni_kb_doc" ("ni_doc_id") ON DELETE CASCADE,  "ni_chunk_index" INTEGER NOT NULL,  "ni_content"     TEXT    NOT NULL,  "ni_embedding"   TEXT,  "ni_created_at"  TEXT    NOT NULL);

CREATE INDEX idx_ni_kb_chunk_doc ON "ni_kb_chunk" ("ni_doc_id");
