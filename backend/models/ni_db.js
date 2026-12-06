/* ================================================================
 * ni_db.js —— 数据库模型与连接
 * 姓名：倪紫微 | 学号：24002120421 |
 * 时间：2026-12-06 | 大模型：Kimi-K3.1-Pro
 * ================================================================ */

'use strict';

const ni_Fs = require('node:fs');
const ni_Path = require('node:path');
const { DatabaseSync: ni_DatabaseSync } = require('node:sqlite');

const ni_DbPath = ni_Path.join(__dirname, '..', 'database', 'xiaoyuzhou.db');

/* 数据库不存在时自动建库并写入测试数据。 */
if (!ni_Fs.existsSync(ni_DbPath)) {
  console.log('[server] 未发现数据库，正在初始化……');
  require('../database/init-db.js');
}

const ni_Db = new ni_DatabaseSync(ni_DbPath);
ni_Db.exec('PRAGMA foreign_keys = ON');

/* 兼容已有数据库：启动时补齐知识库表与索引。 */
function ni_EnsureKbSchema() {
  ni_Db.exec(
    'CREATE TABLE IF NOT EXISTS ni_kb_doc (' +
    '  ni_doc_id     INTEGER PRIMARY KEY AUTOINCREMENT,' +
    '  ni_doc_name   TEXT    NOT NULL,' +
    '  ni_file_type  TEXT    NOT NULL,' +
    '  ni_file_size  INTEGER NOT NULL DEFAULT 0,' +
    '  ni_status     TEXT    NOT NULL DEFAULT \'ready\',' +
    '  ni_chunk_cnt  INTEGER NOT NULL DEFAULT 0,' +
    '  ni_char_cnt   INTEGER NOT NULL DEFAULT 0,' +
    '  ni_uploader   TEXT    DEFAULT \'\',' +
    '  ni_created_at TEXT    NOT NULL' +
    ');' +
    'CREATE TABLE IF NOT EXISTS ni_kb_chunk (' +
    '  ni_chunk_id    INTEGER PRIMARY KEY AUTOINCREMENT,' +
    '  ni_doc_id      INTEGER NOT NULL REFERENCES ni_kb_doc (ni_doc_id) ON DELETE CASCADE,' +
    '  ni_chunk_index INTEGER NOT NULL,' +
    '  ni_content     TEXT    NOT NULL,' +
    '  ni_embedding   TEXT,' +
    '  ni_created_at  TEXT    NOT NULL' +
    ');' +
    'CREATE INDEX IF NOT EXISTS idx_ni_kb_chunk_doc ON ni_kb_chunk (ni_doc_id);'
  );
}

ni_EnsureKbSchema();

module.exports = { niDb: ni_Db };
