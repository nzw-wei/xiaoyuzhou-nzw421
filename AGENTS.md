# AGENTS.md —— 项目开发规则

## 项目结构与技术栈

- 前端：`frontend/` 目录，包含 `html/`、`css/`、`js/`、`fonts/`、`images/`；
  原生 HTML、CSS、JavaScript，禁止使用任何第三方库、框架、CDN 链接；
  `frontend/fonts/` 存放本地字体与 iconfont 图标文件（如果有）。
- 后端：`backend/` 目录，Node.js + Express，RESTful + MVC 风格，
  所有接口以 `/api/` 为前缀，端口固定为 8421。
- 使用 `express.static` 托管 `frontend/` 目录中的前端静态资源。
- 后端通过 `cors` 中间件开放全部跨域访问，本配置仅用于课程作业。
- 后端依赖安装：预先将 npm 源切换为国内镜像：

  ```
  npm config set registry https://registry.npmmirror.com
  ```

- 后端依赖安装：`npm i 包名`
- 数据库选择指导书路径 A：真实 Node.js 后端 + 本地 SQLite 数据库，
  使用 Node.js 22.5+ 内置 `node:sqlite`，数据库文件为 `backend/database/xiaoyuzhou.db`。
- LLM 密钥等敏感配置写入 `backend/.env`，不得出现在代码或 AGENTS.md 中；
  `.env` 必须加入 `.gitignore`。
- 根据后端的要求自行建立和修改数据库表，每张表建立后，插入至少 8 条有真实业务意义的测试数据

## 命名与注释

- CSS 类名、JS 变量名、JS 函数名、数据库表名（及字段相关命名）
  一律以 `ni_` 开头
- 每个文件头部包含注释块：

  ```
  姓名：倪紫微 | 学号：24002120421 |
  时间：yyyy-mm-dd | 大模型：{本次使用的大模型名称}
  ```

## 记录文件（一律追加写入，禁止覆盖已有内容）

- `24002120421-倪紫微-prompt.md`（项目根目录）：每次向 AI 发出开发指令后，
  追加记录：时间 | 提示词全文 | 大模型名称 | 产出与修改
- `24002120421-倪紫微-interface.md`（项目根目录）：每次创建或修改接口后，追加：
  接口路径 | HTTP 方法 | 请求参数（含示例）|
  响应格式（含 JSON 示例）| 修改时间
- `24002120421-倪紫微-database.md`（项目根目录）：每次建表、改表或插入数据后，
  按执行顺序追加对应 SQL 语句（含测试数据的 INSERT），
  要求仅凭此文件即可在新机器上完整重建数据库
- 统一 JSON 响应格式：

  ```json
  { "code": 0, "message": "提示信息", "data": {} }
  ```

  `code = 0` 表示成功，非 0 表示失败

## 前端约定

- 服务器返回的数据和错误信息输出到浏览器控制台（`console.log` / `console.error`）；
- 新页面按实际导航需求设置入口；不要求所有页面都在首页添加超链接。
- 根目录 `index.html` 是 `frontend/html/index.html` 的 GitHub Pages 发布副本（含
  `<base href="./frontend/html/">`）；前台页面每次改动后必须同步该副本，保证发布页与本地一致。
- 首页保留可拖拽的 vv 悬浮球，并使用 localStorage 记忆位置。
