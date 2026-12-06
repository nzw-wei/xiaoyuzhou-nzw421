/* ================================================================
 * ni_ai.routes.js —— 知识库问答（RAG）Express 路由
 * 姓名：倪紫微 | 学号：24002120421 |
 * 时间：2026-12-06 | 大模型：Kimi-K3.1-Pro
 *
 * 功能：TXT / PDF 上传解析、文本切分与向量化、Top-K 检索、
 * 大模型问答及引用来源返回；未配置 API Key 时降级为关键词检索。
 * 挂载路径：/api/ai。
 * ================================================================ */

'use strict';

const ni_Path = require('node:path');
const ni_Express = require('express');
const ni_Multer = require('multer');
const { niDb: ni_Db } = require('../models/ni_db.js');
const { niRequireAdmin: ni_RequireAdmin } = require('../middleware/ni_auth.middleware.js');

const ni_AI_MAX_FILE = 10 * 1024 * 1024;   /* 单文件上限 10MB */
const ni_CHUNK_SIZE = 500;                 /* 每片字数 */
const ni_CHUNK_OVERLAP = 50;               /* 相邻片段重叠字数 */
const ni_MAX_CHUNKS = 300;                 /* 单文件最多切片数，防止大文件把向量接口打爆 */
const ni_EMBED_BATCH = 8;                  /* 向量接口单次批量条数 */

/* ================================================================
 * 一、通用工具
 * ================================================================ */

function ni_Json(ni_Res, ni_HttpStatus, ni_Code, ni_Message, ni_Data) {
  ni_Res.status(ni_HttpStatus).json({
    code: ni_Code,
    message: ni_Message,
    data: ni_Data === undefined ? null : ni_Data
  });
}

function ni_AiOk(ni_Res, ni_Data) {
  return ni_Json(ni_Res, 200, 0, 'ok', ni_Data);
}

function ni_AiFail(ni_Res, ni_Message, ni_HttpStatus, ni_Code) {
  return ni_Json(ni_Res, ni_HttpStatus || 200, ni_Code || 1, ni_Message, null);
}

/* 读取 LLM 配置：优先指导书约定的 LLM_*，兼容项目原有的 ni_LLM_* */
function ni_LlmConfig() {
  return {
    apiKey: process.env.LLM_API_KEY || process.env.ni_LLM_API_KEY || '',
    baseUrl: (process.env.LLM_BASE_URL || process.env.ni_LLM_BASE_URL ||
      'https://api.siliconflow.cn/v1').replace(/\/+$/, ''),
    model: process.env.LLM_MODEL || process.env.ni_LLM_MODEL || 'deepseek-ai/DeepSeek-V4-Flash',
    embedModel: process.env.LLM_EMBED_MODEL || 'BAAI/bge-m3'
  };
}

/* 中文文件名在 multer 中容易被按 latin1 解码，这里尽量还原 UTF-8 */
function ni_FixFileName(ni_Name) {
  const ni_Raw = String(ni_Name || '').trim();
  if (!ni_Raw) return '未命名文件';
  if (!/[\u00C0-\u00FF]/.test(ni_Raw)) return ni_Raw;
  try {
    const ni_Decoded = Buffer.from(ni_Raw, 'latin1').toString('utf8');
    return ni_Decoded.includes('\uFFFD') ? ni_Raw : ni_Decoded;
  } catch (ni_e) {
    return ni_Raw;
  }
}

/* ================================================================
 * 二、文本解析与切分
 * ================================================================ */

async function ni_ParseUpload(ni_File) {
  const ni_Ext = ni_Path.extname(ni_File.originalname || '').toLowerCase();

  if (ni_Ext === '.txt') {
    const ni_Text = ni_File.buffer.toString('utf8').replace(/^\uFEFF/, '');
    return { niType: 'txt', niText: ni_Text, niPages: 0 };
  }

  if (ni_Ext === '.pdf') {
    /* pdf-parse 只在真正上传 PDF 时才加载，避免启动时读它自带的测试文件 */
    const ni_PdfParse = require('pdf-parse');
    const ni_Parsed = await ni_PdfParse(ni_File.buffer);
    return { niType: 'pdf', niText: ni_Parsed.text || '', niPages: ni_Parsed.numpages || 0 };
  }

  throw new Error('仅支持 .txt 与 .pdf 文件');
}

/* 清洗正文：统一换行、压缩空白 */
function ni_CleanText(ni_Text) {
  return String(ni_Text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\u00A0]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/* 滑动窗口切分：尽量在句号 / 换行处断开，保留 50 字重叠以维持上下文 */
function ni_SplitChunks(ni_Text) {
  const ni_Chunks = [];
  const ni_Len = ni_Text.length;
  let ni_Start = 0;

  while (ni_Start < ni_Len && ni_Chunks.length < ni_MAX_CHUNKS) {
    let ni_End = Math.min(ni_Len, ni_Start + ni_CHUNK_SIZE);

    if (ni_End < ni_Len) {
      const ni_Slice = ni_Text.slice(ni_Start, ni_End);
      const ni_Break = Math.max(
        ni_Slice.lastIndexOf('。'),
        ni_Slice.lastIndexOf('！'),
        ni_Slice.lastIndexOf('？'),
        ni_Slice.lastIndexOf('\n')
      );
      if (ni_Break > ni_CHUNK_SIZE * 0.5) ni_End = ni_Start + ni_Break + 1;
    }

    const ni_Content = ni_Text.slice(ni_Start, ni_End).trim();
    if (ni_Content) ni_Chunks.push(ni_Content);

    if (ni_End >= ni_Len) break;
    ni_Start = Math.max(ni_Start + 1, ni_End - ni_CHUNK_OVERLAP);
  }

  return ni_Chunks;
}

/* ================================================================
 * 三、大模型调用
 * ================================================================ */

/* 批量向量化。SiliconFlow 的 /embeddings 支持 input 为字符串数组 */
async function ni_EmbedTexts(ni_Texts, ni_Config) {
  const ni_Vectors = [];

  for (let ni_Offset = 0; ni_Offset < ni_Texts.length; ni_Offset += ni_EMBED_BATCH) {
    const ni_Batch = ni_Texts.slice(ni_Offset, ni_Offset + ni_EMBED_BATCH);
    const ni_Resp = await fetch(ni_Config.baseUrl + '/embeddings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + ni_Config.apiKey
      },
      body: JSON.stringify({
        model: ni_Config.embedModel,
        input: ni_Batch,
        encoding_format: 'float'
      })
    });

    if (!ni_Resp.ok) {
      const ni_Text = await ni_Resp.text();
      throw new Error('向量接口返回 HTTP ' + ni_Resp.status + '：' + ni_Text.slice(0, 200));
    }

    const ni_Result = await ni_Resp.json();
    const ni_Data = Array.isArray(ni_Result.data) ? ni_Result.data : [];
    if (ni_Data.length !== ni_Batch.length) {
      throw new Error('向量接口返回条数与请求不一致');
    }
    ni_Data.forEach(function (ni_Item) {
      ni_Vectors.push(ni_Item.embedding);
    });
  }

  return ni_Vectors;
}

/* 余弦相似度 */
function ni_Cosine(ni_A, ni_B) {
  if (!Array.isArray(ni_A) || !Array.isArray(ni_B) || !ni_A.length || ni_A.length !== ni_B.length) return 0;
  let ni_Dot = 0;
  let ni_NormA = 0;
  let ni_NormB = 0;
  for (let ni_Index = 0; ni_Index < ni_A.length; ni_Index++) {
    ni_Dot += ni_A[ni_Index] * ni_B[ni_Index];
    ni_NormA += ni_A[ni_Index] * ni_A[ni_Index];
    ni_NormB += ni_B[ni_Index] * ni_B[ni_Index];
  }
  if (!ni_NormA || !ni_NormB) return 0;
  return ni_Dot / (Math.sqrt(ni_NormA) * Math.sqrt(ni_NormB));
}

/* 中文按 2-gram、英文按单词切词，用于无 Key 时的关键词检索降级 */
function ni_KeywordTokens(ni_Text) {
  const ni_Lower = String(ni_Text || '').toLowerCase();
  const ni_Latin = ni_Lower.match(/[a-z0-9]{2,}/g) || [];
  const ni_Chinese = ni_Lower.replace(/[^\u4e00-\u9fa5]/g, '');
  const ni_Bigrams = [];
  for (let ni_Index = 0; ni_Index < ni_Chinese.length - 1; ni_Index++) {
    ni_Bigrams.push(ni_Chinese.slice(ni_Index, ni_Index + 2));
  }
  return ni_Latin.concat(ni_Bigrams);
}

function ni_KeywordScore(ni_Question, ni_Content) {
  const ni_QueryTokens = Array.from(new Set(ni_KeywordTokens(ni_Question)));
  if (!ni_QueryTokens.length) return 0;
  const ni_ContentLower = String(ni_Content || '').toLowerCase();
  let ni_Hit = 0;
  ni_QueryTokens.forEach(function (ni_Token) {
    if (ni_ContentLower.indexOf(ni_Token) >= 0) ni_Hit++;
  });
  return ni_Hit / ni_QueryTokens.length;
}

/* 取出全部切片（含向量），用于检索 */
function ni_LoadChunks() {
  return ni_Db.prepare(
    'SELECT c.ni_chunk_id, c.ni_doc_id, c.ni_chunk_index, c.ni_content, c.ni_embedding, ' +
    'd.ni_doc_name FROM ni_kb_chunk c JOIN ni_kb_doc d ON d.ni_doc_id = c.ni_doc_id ' +
    'ORDER BY c.ni_chunk_id'
  ).all();
}

/* 检索 Top-K：有向量走余弦，无向量走关键词，两者都为 0 时也保留少量片段供模型判断 */
async function ni_Retrieve(ni_Question, ni_TopK, ni_Config) {
  const ni_Rows = ni_LoadChunks();
  if (!ni_Rows.length) return [];

  let ni_QueryVector = null;
  if (ni_Config.apiKey) {
    try {
      const ni_Vectors = await ni_EmbedTexts([ni_Question], ni_Config);
      ni_QueryVector = ni_Vectors[0];
    } catch (ni_Error) {
      console.warn('[ai] 问题向量化失败，降级关键词检索：', ni_Error.message);
    }
  }

  const ni_Scored = ni_Rows.map(function (ni_Row) {
    let ni_Score = 0;
    if (ni_QueryVector && ni_Row.ni_embedding) {
      try {
        ni_Score = ni_Cosine(ni_QueryVector, JSON.parse(ni_Row.ni_embedding));
      } catch (ni_e) {
        ni_Score = 0;
      }
    }
    if (!ni_Score) {
      ni_Score = ni_KeywordScore(ni_Question, ni_Row.ni_content);
    }
    return {
      niDocId: ni_Row.ni_doc_id,
      niDocName: ni_Row.ni_doc_name,
      niChunkId: ni_Row.ni_chunk_id,
      niChunkIndex: ni_Row.ni_chunk_index,
      niContent: ni_Row.ni_content,
      niScore: ni_Score
    };
  });

  ni_Scored.sort(function (ni_A, ni_B) { return ni_B.niScore - ni_A.niScore; });
  return ni_Scored.slice(0, ni_TopK);
}

/* 拼系统提示词：只依据资料回答 + 标注引用 + 不知道就说不知道 */
function ni_BuildMessages(ni_Question, ni_Contexts) {
  const ni_Context = ni_Contexts.map(function (ni_Item, ni_Index) {
    return '[资料' + (ni_Index + 1) + '] 来源：' + ni_Item.niDocName +
      '（片段 #' + (ni_Item.niChunkIndex + 1) + '）\n' + ni_Item.niContent;
  }).join('\n\n');

  const ni_System =
    '你是「小宇宙」播客站的星球助手「vv」。你只能依据下面提供的知识库资料回答问题。\n' +
    '规则：\n' +
    '1. 只使用资料中的信息，不得编造、不得引入资料以外的常识；\n' +
    '2. 如果资料不足以回答，直接回答“知识库里没有找到相关内容，建议换个问法或联系人工客服”，不要猜测；\n' +
    '3. 用简洁的中文回答，条理清晰，必要时分点；\n' +
    '4. 每个结论后用 [资料1]、[资料2] 的形式标注引用来源。\n\n' +
    '知识库资料：\n' + (ni_Context || '（当前知识库为空）');

  return [
    { role: 'system', content: ni_System },
    { role: 'user', content: ni_Question }
  ];
}

/* ================================================================
 * 四、路由
 * ================================================================ */

const ni_AiRouter = ni_Express.Router();
const ni_Upload = ni_Multer({
  storage: ni_Multer.memoryStorage(),
  limits: { fileSize: ni_AI_MAX_FILE, files: 1 }
});

/* ---------- 4.1 健康检查（公开） ---------- */
ni_AiRouter.get('/health', function (ni_Req, ni_Res) {
  const ni_Config = ni_LlmConfig();
  const ni_DocCount = ni_Db.prepare('SELECT COUNT(*) AS ni_c FROM ni_kb_doc').get().ni_c;
  const ni_ChunkCount = ni_Db.prepare('SELECT COUNT(*) AS ni_c FROM ni_kb_chunk').get().ni_c;
  const ni_VectorCount = ni_Db.prepare(
    'SELECT COUNT(*) AS ni_c FROM ni_kb_chunk WHERE ni_embedding IS NOT NULL'
  ).get().ni_c;

  return ni_AiOk(ni_Res, {
    llmReady: !!ni_Config.apiKey,
    chatModel: ni_Config.model,
    embedModel: ni_Config.embedModel,
    docCount: ni_DocCount,
    chunkCount: ni_ChunkCount,
    vectorCount: ni_VectorCount
  });
});

/* ---------- 4.2 上传知识库文件（管理员） ---------- */
ni_AiRouter.post('/kb/upload', ni_RequireAdmin, function (ni_Req, ni_Res, ni_Next) {
  ni_Upload.single('file')(ni_Req, ni_Res, function (ni_MulterError) {
    if (ni_MulterError) {
      const ni_Msg = ni_MulterError.code === 'LIMIT_FILE_SIZE'
        ? '文件超过 10MB 上限'
        : '文件上传失败：' + ni_MulterError.message;
      return ni_AiFail(ni_Res, ni_Msg);
    }
    ni_Next();
  });
}, async function (ni_Req, ni_Res) {
  const ni_Started = Date.now();
  const ni_Config = ni_LlmConfig();

  if (!ni_Req.file || !ni_Req.file.buffer || !ni_Req.file.buffer.length) {
    return ni_AiFail(ni_Res, '请选择要上传的文件');
  }

  const ni_DocName = ni_FixFileName(ni_Req.file.originalname);
  const ni_Ext = ni_Path.extname(ni_DocName).toLowerCase();

  if (ni_Ext !== '.txt' && ni_Ext !== '.pdf') {
    return ni_AiFail(ni_Res, '仅支持 .txt 与 .pdf 文件');
  }

  try {
    const ni_Parsed = await ni_ParseUpload(ni_Req.file);
    const ni_Plain = ni_CleanText(ni_Parsed.niText);

    if (ni_Plain.length < 10) {
      return ni_AiFail(ni_Res, '未能从文件中解析出有效文本（扫描版 PDF 需先做 OCR）');
    }

    const ni_Chunks = ni_SplitChunks(ni_Plain);
    if (!ni_Chunks.length) return ni_AiFail(ni_Res, '文件内容切分后为空');

    /* 先写文档主表，拿到自增主键 */
    const ni_DocResult = ni_Db.prepare(
      'INSERT INTO ni_kb_doc (ni_doc_name, ni_file_type, ni_file_size, ni_status, ni_chunk_cnt, ' +
      'ni_char_cnt, ni_uploader, ni_created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      ni_DocName,
      ni_Parsed.niType,
      ni_Req.file.size,
      'ready',
      ni_Chunks.length,
      ni_Plain.length,
      ni_Req.niUser ? (ni_Req.niUser.username || ni_Req.niUser.nickname || '') : '',
      new Date().toISOString().slice(0, 19)
    );

    const ni_DocId = Number(ni_DocResult.lastInsertRowid);

    /* 有 Key 就走真实向量；失败时保留 null，检索自动降级为关键词 */
    let ni_Vectors = null;
    let ni_EmbedError = '';
    if (ni_Config.apiKey) {
      try {
        ni_Vectors = await ni_EmbedTexts(ni_Chunks, ni_Config);
      } catch (ni_Error) {
        ni_EmbedError = ni_Error.message;
        console.warn('[ai] 向量化失败，文档将以无向量方式入库：', ni_EmbedError);
      }
    }

    const ni_InsertChunk = ni_Db.prepare(
      'INSERT INTO ni_kb_chunk (ni_doc_id, ni_chunk_index, ni_content, ni_embedding, ni_created_at) ' +
      'VALUES (?, ?, ?, ?, ?)'
    );
    const ni_NowText = new Date().toISOString().slice(0, 19);

    ni_Chunks.forEach(function (ni_Content, ni_Index) {
      const ni_Embedding = ni_Vectors && ni_Vectors[ni_Index] ? JSON.stringify(ni_Vectors[ni_Index]) : null;
      ni_InsertChunk.run(ni_DocId, ni_Index, ni_Content, ni_Embedding, ni_NowText);
    });

    console.log('[ai] 知识库上传成功：' + ni_DocName + '，切片 ' + ni_Chunks.length +
      '，向量 ' + (ni_Vectors ? ni_Vectors.length : 0) + '，耗时 ' + (Date.now() - ni_Started) + 'ms');

    return ni_AiOk(ni_Res, {
      docId: ni_DocId,
      docName: ni_DocName,
      fileType: ni_Parsed.niType,
      pages: ni_Parsed.niPages,
      charCount: ni_Plain.length,
      chunkCount: ni_Chunks.length,
      vectorized: !!ni_Vectors,
      embedError: ni_EmbedError || ''
    });
  } catch (ni_Error) {
    console.error('[ai] 知识库上传失败：', ni_Error);
    return ni_AiFail(ni_Res, '文件解析失败：' + ni_Error.message);
  }
});

/* ---------- 4.3 文档列表（管理员，搜索 + 分页） ---------- */
ni_AiRouter.get('/kb/docs', ni_RequireAdmin, function (ni_Req, ni_Res) {
  const ni_Page = Math.max(1, parseInt(ni_Req.query.page, 10) || 1);
  const ni_Size = Math.min(50, Math.max(1, parseInt(ni_Req.query.size, 10) || 8));
  const ni_Kw = String(ni_Req.query.kw || '').trim();

  const ni_Where = ni_Kw ? ' WHERE ni_doc_name LIKE ?' : '';
  const ni_Args = ni_Kw ? ['%' + ni_Kw + '%'] : [];

  const ni_Total = ni_Db.prepare('SELECT COUNT(*) AS ni_c FROM ni_kb_doc' + ni_Where)
    .get(...ni_Args).ni_c;

  const ni_Rows = ni_Db.prepare(
    'SELECT * FROM ni_kb_doc' + ni_Where + ' ORDER BY ni_doc_id DESC LIMIT ? OFFSET ?'
  ).all(...ni_Args.concat([ni_Size, (ni_Page - 1) * ni_Size]));

  const ni_List = ni_Rows.map(function (ni_Row) {
    return {
      id: ni_Row.ni_doc_id,
      docName: ni_Row.ni_doc_name,
      fileType: ni_Row.ni_file_type,
      fileSize: ni_Row.ni_file_size,
      status: ni_Row.ni_status,
      chunkCount: ni_Row.ni_chunk_cnt,
      charCount: ni_Row.ni_char_cnt,
      uploader: ni_Row.ni_uploader,
      createdAt: ni_Row.ni_created_at
    };
  });

  return ni_AiOk(ni_Res, { list: ni_List, total: ni_Total, page: ni_Page, size: ni_Size });
});

/* ---------- 4.4 查看某个文档的切片（管理员） ---------- */
ni_AiRouter.get('/kb/docs/:id/chunks', ni_RequireAdmin, function (ni_Req, ni_Res) {
  const ni_DocId = parseInt(ni_Req.params.id, 10);
  if (!ni_DocId) return ni_AiFail(ni_Res, '文档 id 不合法');

  const ni_Doc = ni_Db.prepare('SELECT * FROM ni_kb_doc WHERE ni_doc_id = ?').get(ni_DocId);
  if (!ni_Doc) return ni_Json(ni_Res, 404, 404, '文档不存在', null);

  const ni_Rows = ni_Db.prepare(
    'SELECT ni_chunk_id, ni_chunk_index, ni_content, ni_embedding FROM ni_kb_chunk ' +
    'WHERE ni_doc_id = ? ORDER BY ni_chunk_index LIMIT 200'
  ).all(ni_DocId);

  return ni_AiOk(ni_Res, {
    docId: ni_DocId,
    docName: ni_Doc.ni_doc_name,
    chunks: ni_Rows.map(function (ni_Row) {
      return {
        id: ni_Row.ni_chunk_id,
        index: ni_Row.ni_chunk_index,
        content: ni_Row.ni_content,
        hasEmbedding: !!ni_Row.ni_embedding
      };
    })
  });
});

/* ---------- 4.5 删除文档（管理员，级联删除切片） ---------- */
ni_AiRouter.delete('/kb/docs/:id', ni_RequireAdmin, function (ni_Req, ni_Res) {
  const ni_DocId = parseInt(ni_Req.params.id, 10);
  if (!ni_DocId) return ni_AiFail(ni_Res, '文档 id 不合法');

  const ni_Doc = ni_Db.prepare('SELECT * FROM ni_kb_doc WHERE ni_doc_id = ?').get(ni_DocId);
  if (!ni_Doc) return ni_Json(ni_Res, 404, 404, '文档不存在', null);

  ni_Db.prepare('DELETE FROM ni_kb_chunk WHERE ni_doc_id = ?').run(ni_DocId);
  ni_Db.prepare('DELETE FROM ni_kb_doc WHERE ni_doc_id = ?').run(ni_DocId);

  console.log('[ai] 已删除知识库文档：' + ni_Doc.ni_doc_name);
  return ni_AiOk(ni_Res, { docId: ni_DocId });
});

/* ---------- 4.6 检索问答（公开） ---------- */
ni_AiRouter.post('/chat', ni_Express.json({ limit: '64kb' }), async function (ni_Req, ni_Res) {
  const ni_Started = Date.now();
  const ni_Question = String((ni_Req.body && ni_Req.body.question) || '').trim();

  if (!ni_Question) return ni_AiFail(ni_Res, '请输入你的问题');
  if (ni_Question.length > 500) return ni_AiFail(ni_Res, '问题请控制在 500 字以内');

  const ni_TopK = Math.min(8, Math.max(1, parseInt(ni_Req.body.topK, 10) || 4));
  const ni_Config = ni_LlmConfig();

  try {
    const ni_Contexts = await ni_Retrieve(ni_Question, ni_TopK, ni_Config);

    if (!ni_Contexts.length || ni_Contexts[0].niScore <= 0) {
      return ni_AiOk(ni_Res, {
        answer: '知识库里还没有找到相关内容。请先在后台「知识库」面板上传 TXT 或 PDF 资料，再过来提问。',
        sources: [],
        mode: 'empty',
        model: ni_Config.model
      });
    }

    const ni_Sources = ni_Contexts.map(function (ni_Item) {
      return {
        docId: ni_Item.niDocId,
        docName: ni_Item.niDocName,
        chunkIndex: ni_Item.niChunkIndex,
        score: Number(ni_Item.niScore.toFixed(4)),
        snippet: ni_Item.niContent.slice(0, 120)
      };
    });

    let ni_Answer = '';
    let ni_Mode = 'fallback';

    if (ni_Config.apiKey) {
      try {
        const ni_Resp = await fetch(ni_Config.baseUrl + '/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + ni_Config.apiKey
          },
          body: JSON.stringify({
            model: ni_Config.model,
            messages: ni_BuildMessages(ni_Question, ni_Contexts),
            temperature: 0.3,
            max_tokens: 900
          })
        });

        if (!ni_Resp.ok) {
          const ni_Text = await ni_Resp.text();
          throw new Error('对话接口返回 HTTP ' + ni_Resp.status + '：' + ni_Text.slice(0, 200));
        }

        const ni_Result = await ni_Resp.json();
        ni_Answer = String(
          (ni_Result.choices && ni_Result.choices[0] && ni_Result.choices[0].message &&
            ni_Result.choices[0].message.content) || ''
        ).trim();

        if (ni_Answer) ni_Mode = 'llm';
      } catch (ni_Error) {
        console.warn('[ai] 对话接口调用失败，降级为检索原文：', ni_Error.message);
      }
    }

    /* 无 Key 或调用失败：直接把检索到的片段当作答案，并显式说明 */
    if (!ni_Answer) {
      ni_Answer = '当前未配置大模型 API Key（或调用失败），以下是知识库中检索到的原文片段，供你参考：\n\n' +
        ni_Contexts.map(function (ni_Item, ni_Index) {
          return '[资料' + (ni_Index + 1) + '] ' + ni_Item.niDocName +
            '（片段 #' + (ni_Item.niChunkIndex + 1) + '）\n' + ni_Item.niContent;
        }).join('\n\n');
      ni_Mode = 'fallback';
    }

    console.log('[ai] 问答完成：mode=' + ni_Mode + '，topK=' + ni_Contexts.length +
      '，问题长度=' + ni_Question.length + '，耗时=' + (Date.now() - ni_Started) + 'ms');

    return ni_AiOk(ni_Res, {
      answer: ni_Answer,
      sources: ni_Sources,
      mode: ni_Mode,
      model: ni_Config.model
    });
  } catch (ni_Error) {
    console.error('[ai] 问答处理失败：', ni_Error);
    return ni_AiFail(ni_Res, '问答处理失败：' + ni_Error.message);
  }
});

/* multer / 其他异常统一兜底 */
ni_AiRouter.use(function (ni_Error, ni_Req, ni_Res, ni_Next) {
  console.error('[ai] 路由异常：', ni_Error);
  ni_AiFail(ni_Res, 'AI 服务异常：' + ni_Error.message);
});

module.exports = { niAiRouter: ni_AiRouter, niLlmConfig: ni_LlmConfig };
