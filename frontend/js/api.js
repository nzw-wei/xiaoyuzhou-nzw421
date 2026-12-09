/* ================================================================
 * api.js —— 数据接口层（前后端分离的「前端接口」部分）
 * 项目：小宇宙 App 模仿（网页设计与开发三级项目）
 * 作者：倪紫微    学号：24002120421
 * 本次修改：2026-12-06 | 大模型：Kimi-K3.1-Pro
 * 创建时间：2026-10-12 11:00
 * 最后修改：2026-11-29 14:50（路径 C 静态 JSON → 路径 A 真实后端 RESTful 接口）
 *
 * 设计说明：
 *   1. 后端为 Node.js + Express + SQLite（backend/app.js），采用 RESTful + MVC；
 *   2. 所有接口返回统一结构 { code, message, data }，code = 0 表示成功，
 *      401 表示未登录；
 *   3. 本层统一封装 fetch，自动携带 token，统一处理 401；
 *   4. 提供 20+ 个前端接口，覆盖列表 / 详情 / 搜索 / 登录 / 注册 /
 *      订阅 / 后台 CRUD / 统计 / LLM 摘要。
 * ================================================================ */

/* 接口基础路径：与页面同源，后端服务固定为 8421 端口 */
const ni_API_BASE = '/api';

/* 简易请求缓存（仅用于无副作用的 GET 列表 / 详情，避免重复请求） */
const ni_RequestCache = new Map();

/* ----------------------------------------------------------------
 * 一、底层请求封装
 * ----------------------------------------------------------------
 * @param {string} ni_Method  HTTP 方法
 * @param {string} ni_Path    接口路径，如 /podcasts
 * @param {object} ni_Options { query: Object, body: Object, useCache: Boolean, auth: Boolean }
 * @returns {Promise<any>}   直接返回响应体的 data 字段
 * ---------------------------------------------------------------- */
function ni_Request(ni_Method, ni_Path, ni_Options) {
  const ni_Opts = ni_Options || {};
  const ni_UseCache = ni_Opts.useCache !== false && ni_Method === 'GET';

  /* 拼接查询参数 */
  let ni_Url = ni_API_BASE + ni_Path;
  if (ni_Opts.query && Object.keys(ni_Opts.query).length) {
    const ni_Query = new URLSearchParams();
    Object.keys(ni_Opts.query).forEach(function (ni_Key) {
      const ni_Val = ni_Opts.query[ni_Key];
      if (ni_Val !== undefined && ni_Val !== null && ni_Val !== '') {
        ni_Query.set(ni_Key, ni_Val);
      }
    });
    const ni_Qs = ni_Query.toString();
    if (ni_Qs) ni_Url += '?' + ni_Qs;
  }

  /* 缓存命中直接返回深拷贝 */
  if (ni_UseCache && ni_RequestCache.has(ni_Url)) {
    return ni_RequestCache.get(ni_Url).then(ni_DeepClone);
  }

  const ni_Headers = { 'Content-Type': 'application/json' };

  /* 需要鉴权的接口带上 token */
  if (ni_Opts.auth !== false) {
    const ni_Token = ni_GetToken();
    if (ni_Token) ni_Headers['Authorization'] = 'Bearer ' + ni_Token;
  }

  const ni_FetchOptions = { method: ni_Method, headers: ni_Headers };
  if (ni_Opts.body !== undefined) {
    ni_FetchOptions.body = JSON.stringify(ni_Opts.body);
  }

  const ni_Promise = fetch(ni_Url, ni_FetchOptions).then(function (ni_Response) {
    return ni_Response.json().catch(function () {
      throw new Error('接口返回的不是合法 JSON：' + ni_Url);
    }).then(function (ni_Result) {
      console.log('[api] 响应 ' + ni_Method + ' ' + ni_Url, ni_Result);
      /* 401：登录态失效，清除本地 token 并回登录页 */
      if (ni_Response.status === 401 || ni_Result.code === 401) {
        ni_ClearAuth();
        const ni_Page = window.location.pathname.split('/').pop();
        if (ni_Page !== 'login.html') {
          window.location.href = 'login.html?redirect=' + encodeURIComponent(ni_Page + window.location.search);
        }
        throw new Error('登录已过期，请重新登录');
      }
      if (!ni_Response.ok) {
        throw new Error('网络请求失败：HTTP ' + ni_Response.status);
      }
      if (ni_Result.code !== 0) {
        throw new Error(ni_Result.message || '接口返回异常');
      }
      return ni_Result.data;
    });
  }).catch(function (ni_Error) {
    console.error('[api] 错误 ' + ni_Method + ' ' + ni_Url, ni_Error);
    throw ni_Error;
  });

  if (ni_UseCache) {
    ni_RequestCache.set(ni_Url, ni_Promise);
    /* 缓存失败时移除，避免污染后续请求 */
    ni_Promise.catch(function () {
      ni_RequestCache.delete(ni_Url);
    });
  }

  return ni_Promise.then(ni_DeepClone);
}

/* 清空缓存（后台增删改后调用，保证再进前台能看到最新数据） */
function ni_ClearApiCache() {
  ni_RequestCache.clear();
}

/* ----------------------------------------------------------------
 * 二、深拷贝（兼容不支持 structuredClone 的浏览器）
 * ---------------------------------------------------------------- */
function ni_DeepClone(ni_Value) {
  if (ni_Value === null || ni_Value === undefined) return ni_Value;
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(ni_Value);
    } catch (ni_e) {
      /* 含不可克隆类型时降级到 JSON 方案 */
    }
  }
  return JSON.parse(JSON.stringify(ni_Value));
}

/* ================================================================
 * 三、前台数据接口（公开，无需登录）
 * ================================================================ */

/* 接口 1：首页聚合数据（GET /api/recommend） */
function ni_FetchRecommend() {
  return ni_Request('GET', '/recommend');
}

/* 接口 2：播客列表（GET /api/podcasts?page=&size=&kw=&category=） */
function ni_FetchPodcasts(ni_Params) {
  return ni_Request('GET', '/podcasts', { query: ni_Params });
}

/* 接口 3：播客详情（GET /api/podcasts/:id） */
function ni_FetchPodcastDetail(ni_PodcastId) {
  return ni_Request('GET', '/podcasts/' + encodeURIComponent(ni_PodcastId));
}

/* 接口 4：单集列表（GET /api/episodes?page=&size=&kw=&category=&podcastId=） */
function ni_FetchEpisodes(ni_Params) {
  return ni_Request('GET', '/episodes', { query: ni_Params });
}

/* 接口 5：单集详情，含章节与评论（GET /api/episodes/:id） */
function ni_FetchEpisodeDetail(ni_EpisodeId) {
  return ni_Request('GET', '/episodes/' + encodeURIComponent(ni_EpisodeId));
}

/* 接口 6：全局搜索（GET /api/search?kw=&page=&size=） */
function ni_SearchAll(ni_Keyword, ni_Params) {
  const ni_Query = Object.assign({ kw: ni_Keyword }, ni_Params || {});
  return ni_Request('GET', '/search', { query: ni_Query });
}

/* 接口 7：分类列表（GET /api/categories） */
function ni_FetchCategories() {
  return ni_Request('GET', '/categories');
}

/* ================================================================
 * 四、用户接口
 * ================================================================ */

/* 接口 8：获取图形验证码（GET /api/captcha）
 * 返回 { captchaId, image, expireIn }
 *   - captchaId 随登录/注册请求一起提交，供服务端校验
 *   - image 是 data:image/svg+xml;base64,... 可直接赋给 img.src
 * 验证码答案只存在服务端，前端拿不到明文，无法伪造。 */
function ni_FetchCaptcha() {
  return ni_Request('GET', '/captcha', { auth: false, useCache: false });
}

/* 接口 9：登录（POST /api/user/login）
 * 需同时提交 captchaId 与用户输入的 captcha，服务端校验通过才比对密码 */
function ni_Login(ni_Username, ni_Password, ni_CaptchaId, ni_Captcha) {
  return ni_Request('POST', '/user/login', {
    body: {
      username: ni_Username,
      password: ni_Password,
      captchaId: ni_CaptchaId,
      captcha: ni_Captcha
    },
    auth: false
  });
}

/* 接口 10：注册（POST /api/user/register），同样需要 captchaId + captcha */
function ni_Register(ni_Payload) {
  return ni_Request('POST', '/user/register', {
    body: ni_Payload,
    auth: false
  });
}

/* 接口 11：当前用户信息（GET /api/user/profile，需登录） */
function ni_FetchUser() {
  return ni_Request('GET', '/user/profile');
}

/* 接口 12：我的订阅列表（GET /api/user/subscriptions，需登录） */
function ni_FetchMySubscriptions() {
  return ni_Request('GET', '/user/subscriptions');
}

/* 接口 13：新增 / 取消订阅（POST 或 DELETE /api/user/subscriptions/:pid） */
function ni_ToggleSubscribeApi(ni_PodcastId, ni_Subscribe) {
  const ni_Path = '/user/subscriptions' + (ni_Subscribe ? '' : '/' + encodeURIComponent(ni_PodcastId));
  const ni_Method = ni_Subscribe ? 'POST' : 'DELETE';
  return ni_Request(ni_Method, ni_Path, {
    body: ni_Subscribe ? { podcastId: ni_PodcastId } : undefined
  });
}

/* ================================================================
 * 五、LLM 接口
 * ================================================================ */

/* 接口 14：AI 生成单集摘要（POST /api/ai/summary） */
function ni_FetchAiSummary(ni_EpisodeId) {
  return ni_Request('POST', '/ai/summary', { body: { episodeId: ni_EpisodeId } });
}

/* ================================================================
 * 六、后台管理接口（全部需登录）
 * ================================================================ */

/* 接口 15：仪表盘统计（GET /api/admin/stat/overview） */
function ni_FetchStatOverview() {
  return ni_Request('GET', '/admin/stat/overview');
}

/* 接口 16：后台实体列表（GET /api/admin/:entity?page=&size=&kw=&status=） */
function ni_FetchAdminList(ni_Entity, ni_Params) {
  return ni_Request('GET', '/admin/' + ni_Entity, { query: ni_Params });
}

/* 接口 17：后台新增（POST /api/admin/:entity） */
function ni_AdminCreate(ni_Entity, ni_Payload) {
  return ni_Request('POST', '/admin/' + ni_Entity, { body: ni_Payload });
}

/* 接口 18：后台修改（PUT /api/admin/:entity/:id） */
function ni_AdminUpdate(ni_Entity, ni_Id, ni_Payload) {
  return ni_Request('PUT', '/admin/' + ni_Entity + '/' + encodeURIComponent(ni_Id), { body: ni_Payload });
}

/* 接口 19：后台删除（DELETE /api/admin/:entity/:id） */
function ni_AdminDelete(ni_Entity, ni_Id) {
  return ni_Request('DELETE', '/admin/' + ni_Entity + '/' + encodeURIComponent(ni_Id));
}

/* ================================================================
 * 七、通用工具函数
 * ================================================================ */

/* 读取 URL 查询参数 */
function ni_GetQuery(ni_Key) {
  const ni_Params = new URLSearchParams(window.location.search);
  return ni_Params.get(ni_Key);
}

/* 秒数格式化为 mm:ss 或 hh:mm:ss */
function ni_FormatDuration(ni_Seconds) {
  const ni_Total = Math.max(0, Math.floor(Number(ni_Seconds) || 0));
  const ni_Hour = Math.floor(ni_Total / 3600);
  const ni_Minute = Math.floor((ni_Total % 3600) / 60);
  const ni_Second = ni_Total % 60;
  const ni_Pad = function (ni_n) {
    return ni_n < 10 ? '0' + ni_n : String(ni_n);
  };
  if (ni_Hour > 0) {
    return ni_Pad(ni_Hour) + ':' + ni_Pad(ni_Minute) + ':' + ni_Pad(ni_Second);
  }
  return ni_Pad(ni_Minute) + ':' + ni_Pad(ni_Second);
}

/* 播放量等大数字格式化：12345 -> 1.2万 */
function ni_FormatCount(ni_Count) {
  const ni_Num = Number(ni_Count) || 0;
  if (ni_Num >= 10000) {
    return (ni_Num / 10000).toFixed(1) + '万';
  }
  return String(ni_Num);
}

/* 生成安全文本（防止 XSS） */
function ni_EscapeHtml(ni_Text) {
  return String(ni_Text == null ? '' : ni_Text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* 防抖函数 */
function ni_Debounce(ni_Fn, ni_Delay) {
  let ni_Timer = null;
  return function () {
    const ni_Args = arguments;
    const ni_Self = this;
    clearTimeout(ni_Timer);
    ni_Timer = setTimeout(function () {
      ni_Fn.apply(ni_Self, ni_Args);
    }, ni_Delay);
  };
}

/* 播放状态持久化（本地，供顶栏「继续收听」使用） */
function ni_SavePlaying(ni_Data) {
  try {
    localStorage.setItem(ni_KEY_PLAYING, JSON.stringify(ni_Data));
  } catch (ni_e) {
    /* 忽略 */
  }
}

function ni_GetPlaying() {
  try {
    const ni_Raw = localStorage.getItem(ni_KEY_PLAYING);
    return ni_Raw ? JSON.parse(ni_Raw) : null;
  } catch (ni_e) {
    return null;
  }
}

/* ================================================================
 * 八、AI 知识库接口（LLM 实验 · RAG）
 * ================================================================ */

/* 接口 20：RAG 检索问答（POST /api/ai/chat，公开）
 * 后端流程：问题向量化 → 余弦相似度 Top-K → 拼提示词 → 大模型生成 → 返回引用来源 */
function ni_AiChat(ni_Question, ni_TopK) {
  return ni_Request('POST', '/ai/chat', {
    body: { question: ni_Question, topK: ni_TopK || 4 },
    auth: false,
    useCache: false
  });
}

/* 接口 21：知识库健康状态（GET /api/ai/health） */
function ni_AiHealth() {
  return ni_Request('GET', '/ai/health', { auth: false, useCache: false });
}

/* 接口 22：后台知识库文档列表（GET /api/ai/kb/docs?page=&size=&kw=） */
function ni_KbFetchDocs(ni_Params) {
  return ni_Request('GET', '/ai/kb/docs', { query: ni_Params, useCache: false });
}

/* 接口 23：查看某文档的切片（GET /api/ai/kb/docs/:id/chunks） */
function ni_KbFetchChunks(ni_DocId) {
  return ni_Request('GET', '/ai/kb/docs/' + encodeURIComponent(ni_DocId) + '/chunks', { useCache: false });
}

/* 接口 24：删除知识库文档（DELETE /api/ai/kb/docs/:id） */
function ni_KbDeleteDoc(ni_DocId) {
  return ni_Request('DELETE', '/ai/kb/docs/' + encodeURIComponent(ni_DocId));
}

/* 接口 25：上传知识库文件（POST /api/ai/kb/upload，multipart/form-data）
 * 文件上传不能用 JSON 请求体，因此单独用 fetch 组装 FormData；
 * 鉴权、401 处理、统一响应体解析规则与 ni_Request 保持一致。 */
function ni_KbUploadDoc(ni_File) {
  const ni_Headers = {};
  const ni_Token = ni_GetToken();
  if (ni_Token) ni_Headers['Authorization'] = 'Bearer ' + ni_Token;

  const ni_Form = new FormData();
  ni_Form.append('file', ni_File);
  const ni_Url = ni_API_BASE + '/ai/kb/upload';

  return fetch(ni_Url, {
    method: 'POST',
    headers: ni_Headers,
    body: ni_Form
  }).then(function (ni_Response) {
    return ni_Response.json().catch(function () {
      throw new Error('上传接口返回的不是合法 JSON');
    }).then(function (ni_Result) {
      console.log('[api] 响应 POST ' + ni_Url, ni_Result);
      if (ni_Response.status === 401 || ni_Result.code === 401) {
        ni_ClearAuth();
        window.location.href = 'login.html?redirect=' + encodeURIComponent('admin.html');
        throw new Error('登录已过期，请重新登录');
      }
      if (!ni_Response.ok || ni_Result.code !== 0) {
        throw new Error(ni_Result.message || '文件上传失败');
      }
      return ni_Result.data;
    });
  }).catch(function (ni_Error) {
    console.error('[api] 错误 POST ' + ni_Url, ni_Error);
    throw ni_Error;
  });
}
