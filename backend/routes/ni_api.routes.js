/* ================================================================
 * ni_api.routes.js —— RESTful API 路由
 * 姓名：倪紫微 | 学号：24002120421 |
 * 时间：2026-12-06 | 大模型：Kimi-K3.1-Pro
 * ================================================================ */

'use strict';

const ni_Express = require('express');
const ni_Controller = require('../controllers/ni_api.controller.js');
const {
  niRequireAuth: ni_RequireAuth,
  niRequireAdmin: ni_RequireAdmin
} = require('../middleware/ni_auth.middleware.js');

const ni_ApiRouter = ni_Express.Router();

function ni_GetQuery(ni_Req) {
  return new URLSearchParams(ni_Req.originalUrl.split('?')[1] || '');
}

/* 公开接口 */
ni_ApiRouter.get('/recommend', function (ni_Req, ni_Res) {
  return ni_Controller.niHandleRecommend(ni_Res);
});
ni_ApiRouter.get('/podcasts', function (ni_Req, ni_Res) {
  return ni_Controller.niHandlePodcastList(ni_Res, ni_GetQuery(ni_Req));
});
ni_ApiRouter.get('/podcasts/:id', function (ni_Req, ni_Res) {
  return ni_Controller.niHandlePodcastDetail(ni_Res, ni_Req.params.id);
});
ni_ApiRouter.get('/episodes', function (ni_Req, ni_Res) {
  return ni_Controller.niHandleEpisodeList(ni_Res, ni_GetQuery(ni_Req), true);
});
ni_ApiRouter.get('/episodes/:id', function (ni_Req, ni_Res) {
  return ni_Controller.niHandleEpisodeDetail(ni_Res, ni_Req.params.id);
});
ni_ApiRouter.get('/search', function (ni_Req, ni_Res) {
  return ni_Controller.niHandleSearch(ni_Res, ni_GetQuery(ni_Req));
});
ni_ApiRouter.get('/categories', function (ni_Req, ni_Res) {
  return ni_Controller.niHandleCategoryList(ni_Res);
});
ni_ApiRouter.get('/captcha', function (ni_Req, ni_Res) {
  return ni_Controller.niHandleCaptchaGet(ni_Res);
});

/* 账号与 AI 摘要 */
ni_ApiRouter.post('/user/login', ni_Controller.niHandleLogin);
ni_ApiRouter.post('/user/register', ni_Controller.niHandleRegister);
ni_ApiRouter.post('/ai/summary', ni_Controller.niHandleAiSummary);

/* 当前用户接口 */
ni_ApiRouter.get('/user/profile', ni_RequireAuth, function (ni_Req, ni_Res) {
  return ni_Controller.niHandleProfile(ni_Res, ni_Req.niSession);
});
ni_ApiRouter.get('/user/subscriptions', ni_RequireAuth, function (ni_Req, ni_Res) {
  return ni_Controller.niHandleSubList(ni_Res, ni_Req.niSession);
});
ni_ApiRouter.post('/user/subscriptions', ni_RequireAuth, function (ni_Req, ni_Res) {
  const ni_PodcastId = String((ni_Req.body && ni_Req.body.podcastId) || '');
  return ni_Controller.niHandleSubCreate(ni_Res, ni_Req.niSession, ni_PodcastId);
});
ni_ApiRouter.delete('/user/subscriptions/:podcastId', ni_RequireAuth, function (ni_Req, ni_Res) {
  return ni_Controller.niHandleSubDelete(ni_Res, ni_Req.niSession, ni_Req.params.podcastId);
});

/* 管理后台接口 */
ni_ApiRouter.get('/admin/stat/overview', ni_RequireAdmin, function (ni_Req, ni_Res) {
  return ni_Controller.niHandleStatOverview(ni_Res);
});
ni_ApiRouter.get('/admin/:entity', ni_RequireAdmin, function (ni_Req, ni_Res) {
  return ni_Controller.niHandleAdminList(ni_Res, ni_Req.params.entity, ni_GetQuery(ni_Req));
});
ni_ApiRouter.post('/admin/:entity', ni_RequireAdmin, function (ni_Req, ni_Res) {
  return ni_Controller.niHandleAdminCreate(ni_Req, ni_Res, ni_Req.params.entity);
});
ni_ApiRouter.put('/admin/:entity/:id', ni_RequireAdmin, function (ni_Req, ni_Res) {
  return ni_Controller.niHandleAdminUpdate(ni_Req, ni_Res, ni_Req.params.entity, ni_Req.params.id);
});
ni_ApiRouter.delete('/admin/:entity/:id', ni_RequireAdmin, function (ni_Req, ni_Res) {
  return ni_Controller.niHandleAdminDelete(ni_Res, ni_Req.params.entity, ni_Req.params.id);
});

module.exports = { niApiRouter: ni_ApiRouter };
