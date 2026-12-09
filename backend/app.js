/* ================================================================
 * app.js —— 小宇宙网站 Express 统一启动入口
 * 姓名：倪紫微 | 学号：24002120421 |
 * 时间：2026-12-09 | 大模型：Kimi-K3.1-Pro
 *
 * 架构：Express + RESTful 路由 + MVC 分层 + CORS + 静态资源托管。
 * 所有业务接口以 /api/ 为前缀，服务端口固定为 8421。
 * 启动：npm start
 * ================================================================ */

'use strict';

const ni_Path = require('node:path');
const ni_Dotenv = require('dotenv');
const ni_Express = require('express');
const ni_Cors = require('cors');

ni_Dotenv.config({ path: ni_Path.join(__dirname, '.env'), quiet: true });

const { niApiRouter: ni_ApiRouter } = require('./routes/ni_api.routes.js');
const { niAiRouter: ni_AiRouter, niLlmConfig: ni_LlmConfig } = require('./routes/ni_ai.routes.js');

const ni_Port = 8421;
const ni_FrontendRoot = ni_Path.resolve(__dirname, '..', 'frontend');
const ni_App = ni_Express();

ni_App.disable('x-powered-by');
ni_App.use(ni_Cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
/* RAG 路由先挂载，保留问答接口自己的 64KB JSON 限制。 */
ni_App.use('/api/ai', ni_AiRouter);
ni_App.use(ni_Express.json({ limit: '1mb' }));

/* 主业务 RESTful 路由。 */
ni_App.use('/api', ni_ApiRouter);

ni_App.use('/api', function (ni_Req, ni_Res) {
  return ni_Res.status(404).json({
    code: 404,
    message: '接口不存在：' + ni_Req.method + ' ' + ni_Req.originalUrl.split('?')[0],
    data: null
  });
});

/* 根路径跳转到 html 目录首页，保证页面内相对链接按 /html/ 解析。
 * 静态资源由 express.static 托管，HTML 不缓存，其余资源缓存 60 秒。 */
ni_App.get('/', function (ni_Req, ni_Res) {
  return ni_Res.redirect(302, '/html/index.html');
});
ni_App.use(ni_Express.static(ni_FrontendRoot, {
  index: 'index.html',
  dotfiles: 'ignore',
  setHeaders: function (ni_Res, ni_FilePath) {
    const ni_Cache = ni_Path.extname(ni_FilePath).toLowerCase() === '.html'
      ? 'no-store'
      : 'public, max-age=60';
    ni_Res.setHeader('Cache-Control', ni_Cache);
  }
}));
ni_App.use(function (ni_Req, ni_Res) {
  return ni_Res.status(404).type('text/plain').send('404 Not Found');
});

/* JSON 解析、文件上传及控制器异常统一返回 JSON。 */
ni_App.use(function (ni_Error, ni_Req, ni_Res, ni_Next) {
  if (ni_Res.headersSent) return ni_Next(ni_Error);
  console.error('[server] 请求处理失败：', ni_Error);
  return ni_Res.status(ni_Error.status || 500).json({
    code: ni_Error.status === 400 ? 1 : 500,
    message: ni_Error.status === 400 ? '请求体不是合法 JSON' : '服务器内部错误：' + ni_Error.message,
    data: null
  });
});

ni_App.listen(ni_Port, '127.0.0.1', function () {
  const ni_Config = ni_LlmConfig();
  console.log('');
  console.log('  小宇宙网站已启动（Express + RESTful MVC）');
  console.log('  前台首页：http://127.0.0.1:' + ni_Port + '/html/index.html');
  console.log('  AI 问答： http://127.0.0.1:' + ni_Port + '/html/ai.html');
  console.log('  管理后台：http://127.0.0.1:' + ni_Port + '/html/admin.html');
  console.log('  LLM 配置：' + (ni_Config.apiKey ? '已读取 API Key' : '未配置 LLM_API_KEY（将降级为本地检索）'));
  console.log('  对话模型：' + ni_Config.model + '　向量模型：' + ni_Config.embedModel);
  console.log('  登录账号：24002120421 / admin123456（管理员）');
  console.log('             demo / demo123456（普通用户）');
  console.log('');
});
