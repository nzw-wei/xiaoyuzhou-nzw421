/* ================================================================
 * ni_auth.middleware.js —— 登录与管理员鉴权中间件
 * 姓名：倪紫微 | 学号：24002120421 |
 * 时间：2026-12-06 | 大模型：Kimi-K3.1-Pro
 * ================================================================ */

'use strict';

const { niGetTokenUser: ni_GetTokenUser } = require('../controllers/ni_api.controller.js');

function ni_RequireAuth(ni_Req, ni_Res, ni_Next) {
  const ni_Session = ni_GetTokenUser(ni_Req);
  if (!ni_Session) {
    return ni_Res.status(401).json({ code: 401, message: '未登录或登录已过期', data: null });
  }
  ni_Req.niSession = ni_Session;
  ni_Req.niUser = ni_Session;
  return ni_Next();
}

function ni_RequireAdmin(ni_Req, ni_Res, ni_Next) {
  return ni_RequireAuth(ni_Req, ni_Res, function () {
    if (ni_Req.niSession.role !== 'admin') {
      return ni_Res.status(403).json({ code: 403, message: '无权限访问后台，需要管理员账号', data: null });
    }
    return ni_Next();
  });
}

module.exports = {
  niRequireAuth: ni_RequireAuth,
  niRequireAdmin: ni_RequireAdmin
};
