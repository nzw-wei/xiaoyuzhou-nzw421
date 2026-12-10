# 小宇宙 App 模仿 · 移动端全栈项目

> 《网页设计与开发》课程三级项目
>
> **作者**：倪紫微　**学号**：24002120421
>
> **完成时间**：2026-11
>
> **代码仓库**：[GitHub](https://github.com/nzw-wei/xiaoyuzhou-nzw421) ｜ [Gitee](https://gitee.com/neusoft_wangyao_jsj/webprojectniziwei)

一个模仿「小宇宙」App 的**移动端播客网站**，前端为移动端单列布局（390px 手机画布 + 底部 Tab 导航），后端为 Node.js + Express + SQLite（**路径 A：真实后端 + 真实数据库**），采用 RESTful + MVC 分层结构，所有接口以 `/api/` 为前缀，端口固定为 **8421**。

**技术栈严格限定**：前端只用原生 HTML5 + CSS3 + JavaScript（ES6+），**不使用任何框架或第三方库**（无 Bootstrap / Vue / React / jQuery / ECharts）；后端统一使用 Express 路由与控制器，按模型、控制器、路由、鉴权中间件分层，通过 `cors` 开放跨域、`express.static` 托管静态资源，并通过 `multer` + `pdf-parse` 处理知识库文件上传与 PDF 解析。所有图片、图标、字体、样式、脚本均为本地资源（字体为 `frontend/fonts/` 下自带的思源黑体 woff2 子集），**全程不加载任何 CDN 或外部网络资源**。

> **LLM 实验（知识库管理 / RAG）**：新增 `frontend/html/ai.html` 前台问答页与后台「知识库」面板，
> 支持上传 TXT / PDF → 解析 → 切分 → 硅基流动向量化 → Top-K 检索 → 大模型生成答案并标注引用来源。
> 前台首页、分类、搜索、个人、订阅、单集页右下角有可拖动的「vv 星球」悬浮球（`frontend/js/common.js` 的 `niInitAiFab()` 注入，
> 样式在 `frontend/css/global.css`），点击进入 AI 问答页；拖到任意位置后刷新仍会记住。

**移动端说明**：本项目按任务书「移动端网站，不要求响应式」的要求，前台整站以 390px 手机为基准的单列布局，所有尺寸按 390/480 等比收敛，真机 1:1 呈现。
在桌面浏览器中打开时，会居中显示为一块手机大小的画布（便于演示与截图）；
在真机或浏览器 DevTools 的移动模拟（iPhone / Android）下，自然铺满整屏。

**后台说明**：`frontend/html/admin.html` 是面向管理员的内容管理后台，按**电脑端**设计——
宽屏（≥ 900px）下为「左侧竖排导航 + 右侧宽内容区」，统计卡四列、图表三列、表格铺满；
窄屏自动回退为顶部分类条，保证在手机上也能查看。后台数据全部来自 SQLite 真实库，
未登录或普通用户（`role` 非 `admin`）访问会被前端守卫与后端 `403` 双重拦截：
守卫直接在页面内渲染「请先登录 / 无权限访问」说明卡，不再跳转登录页来回打转；
普通用户在个人页点「内容管理后台」也只弹一句提示，页面保持不动。

---

## 一、快速启动

### 1.1 环境要求

| 项目 | 要求 |
| --- | --- |
| Node.js | **≥ 22.5.0**（依赖内置的 `node:sqlite` 模块；本项目在 22.22.2 下开发验证） |
| 浏览器 | Chrome / Edge 等支持 ES6+ 的现代浏览器 |
| 数据库 | **无需另装**，SQLite 由 Node.js 内置模块提供，数据文件已随项目附带 |

### 1.2 启动步骤

```bash
# 1. 安装后端依赖（express / cors / dotenv / multer / pdf-parse）
npm install

# 2. 配置环境变量（填入硅基流动 API Key，详见 1.5）
copy backend\.env.example backend\.env

# 3. 启动（在项目根目录执行，不是 backend 目录）
npm start
# 等价于 node backend/app.js
```

启动后终端会输出：

```
  小宇宙网站已启动
  前台首页：http://localhost:8421/html/index.html
  管理后台：http://localhost:8421/html/admin.html
  登录账号：24002120421 / admin123456（管理员）
             demo / demo123456（普通用户）
```

浏览器打开 **<http://localhost:8421/html/index.html>** 即可。

> ⚠️ **必须通过服务器访问**。本项目使用 `fetch` 调用同源接口（`/api/*`），直接双击 HTML 文件（`file://` 协议）会因跨域限制导致数据加载失败。
>
> **GitHub Pages 静态预览**：<https://nzw-wei.github.io/xiaoyuzhou-nzw421/>。仓库根目录 `index.html` 是 `frontend/html/index.html` 的发布副本，通过 `<base href="./frontend/html/">` 保留现有 CSS、JS、图片、字体和页面路径，现有分支 Pages 会直接发布该首页。Pages 不提供 Express / SQLite，因此 `/api/` 数据、登录等动态功能仍需运行本地后端。

### 1.3 演示账号

| 角色 | 用户名 | 密码 | 说明 |
| --- | --- | --- | --- |
| 管理员 | `24002120421` | `admin123456` | 学号账号，可进入后台管理 |
| 普通用户 | `demo` | `demo123456` | 演示账号 |

### 1.4 重置数据库（可选）

如果测试时把数据改乱了，可一键重建：

```bash
node backend/database/init-db.js
```

该命令会依据 `backend/database/schema.sql`（建表）与 `data/*.json`（种子数据）**重新生成** `backend/database/xiaoyuzhou.db` 和 `seed.sql`。

### 1.5 接入硅基流动（LLM 实验 · 知识库问答）

不配置 Key 也能跑：知识库可以正常上传、切分、检索，问答会**降级为返回检索原文**（`mode=fallback`），功能可完整演示。

接入真实大模型的步骤：

1. 打开 <https://cloud.siliconflow.cn/account/ak> 新建一个 API Key；
2. 复制模板并填入 Key（Key 只写在 `backend/.env`，该文件已被 `.gitignore` 排除）：

```bash
copy backend\.env.example backend\.env
```

```ini
# backend/.env
LLM_API_KEY=sk-你的密钥
LLM_BASE_URL=https://api.siliconflow.cn/v1
LLM_MODEL=deepseek-ai/DeepSeek-V4-Flash
LLM_EMBED_MODEL=BAAI/bge-m3
```

3. 重启 `npm start`，启动日志出现「已读取 API Key」即成功；
4. 进入后台「知识库」面板上传 TXT / PDF，再打开前台 <http://localhost:8421/html/ai.html> 提问。

> 对话与向量模型名请以硅基流动控制台的「模型广场」为准，改 `.env` 即可切换，无需改代码。
> 服务端口固定为 **8421**，不通过环境变量覆盖。

---

## 二、项目结构

```
xiaoyuzhou-app/
├── frontend/                   前端静态资源
│   ├── html/                   页面（10 个）
│   │   ├── index.html          首页 · 发现
│   │   ├── ai.html             AI 知识库问答（LLM 实验）
│   │   ├── category.html       二级 · 栏目首页
│   │   ├── search.html         搜索
│   │   ├── subscriptions.html  我的订阅
│   │   ├── profile.html        我的 · 个人中心
│   │   ├── player.html         沉浸式播放器（内容铺满 390 画布）
│   │   ├── login.html          登录
│   │   ├── register.html       注册
│   │   └── admin.html          后台管理
│   │
│   ├── css/                    样式（1 个统一入口 + 1 个全局 + 8 个页面级，按需拆分不硬凑）
│   │   ├── niziwei.css         统一入口（文件名为本人姓名全拼），10 个页面第一行都引它
│   │   ├── global.css          全局：变量 / 重置 / 顶栏 / 按钮 / 卡片 / 页脚 / 深色模式
│   │   ├── index.css           首页
│   │   ├── category.css        栏目首页
│   │   ├── search.css          搜索
│   │   ├── subscriptions.css   订阅管理
│   │   ├── profile.css         个人中心
│   │   ├── player.css          播放器
│   │   ├── login.css           登录 + 注册（两页共用一套表单样式）
│   │   ├── ai.css              AI 问答（气泡 / 引用来源 / 底部输入条）
│   │   └── admin.css           后台管理
│   │
│   ├── js/                     脚本（2 个公共 + 9 个页面级）
│   │   ├── api.js              接口层：统一请求封装、缓存、鉴权头、格式化工具
│   │   ├── common.js           公共：顶栏渲染、登录态、主题切换、页脚、全局交互
│   │   ├── index.js            首页
│   │   ├── category.js         栏目首页
│   │   ├── search.js           搜索
│   │   ├── subscriptions.js    订阅管理
│   │   ├── profile.js          个人中心
│   │   ├── player.js           播放器
│   │   ├── login.js            登录
│   │   ├── register.js         注册
│   │   ├── ai.js               AI 问答（提问、渲染答案与引用来源）
│   │   └── admin.js            后台管理（含知识库面板）
│   │
│   ├── fonts/                  本地字体文件（2 个 woff2，思源黑体子集，SIL OFL 1.1 授权，随项目分发）
│   │   ├── niziwei-sans-regular.woff2
│   │   └── niziwei-sans-bold.woff2
│   │
│   └── images/                 本地图片（29 个：18 个 SVG 图标与头像 + 11 张 JPG 封面）
│
├── data/                       种子数据源（5 个 JSON，仅在 init-db.js 生成 seed.sql 时读取；运行时不读 JSON）
│   ├── podcasts.json
│   ├── episodes.json
│   ├── recommend.json
│   ├── home.json
│   └── user.json
│
├── backend/                    Node.js + Express 后端（RESTful + MVC）
│   ├── app.js                  统一入口：CORS、JSON 解析、路由、静态托管、8421 端口
│   ├── controllers/
│   │   └── ni_api.controller.js 主业务控制器
│   ├── models/
│   │   └── ni_db.js            SQLite 数据库模型与连接
│   ├── routes/
│   │   ├── ni_api.routes.js    主业务 RESTful 路由
│   │   └── ni_ai.routes.js     RAG 上传、检索与问答路由
│   ├── middleware/
│   │   └── ni_auth.middleware.js 登录与管理员鉴权
│   ├── ttf-glyph.js            图形验证码字体轮廓工具
│   ├── api-test.js             接口自测脚本（30 项，`node backend/api-test.js`）
│   ├── .env.example            环境变量模板（复制为 .env 后填 Key）
│   └── database/
│       ├── schema.sql          建表 SQL（9 张表，含知识库 2 张）
│       ├── seed.sql            种子数据 SQL（由 init-db.js 自动生成）
│       ├── init-db.js          数据库初始化脚本
│       └── xiaoyuzhou.db       SQLite 数据文件（随项目交付，开箱即用）
│
├── index.html                  Pages 根入口（frontend/html/index.html 的发布副本）
├── AGENTS.md                   项目开发约定（技术栈约束 / 命名规范 / 常见坑位 / 自检清单）
├── 24002120421-倪紫微-prompt.md     LLM 提示词记录（11 条开发对话 + 站内 RAG 提示词设计）
├── 24002120421-倪紫微-interface.md  28 个接口的完整说明（参数表 + 真实响应示例 + 状态码）
├── 24002120421-倪紫微-database.md   9 张表字段说明 + 完整 DDL + 索引 + 重建步骤 + 测试数据
├── 24002120421-倪紫微.sql           数据库导出（DROP/CREATE + 当前库全部测试数据）
└── README.md                   本文件
```

---

## 三、页面清单（共 10 个页面，超出 8 页要求）

| 序号 | 文件 | 层级 | 主要功能 |
| --- | --- | --- | --- |
| 0 | `frontend/html/ai.html` | 自选（LLM） | 知识库问答：快捷问题、气泡对话、引用来源与相似度、底部固定输入条、大模型 / 降级模式标记 |
| 1 | `frontend/html/index.html` | 一级（首页） | 大标题页头（滚动收起）、搜索入口、分类胶囊（运营入口 + 分类筛选）、左文右图广告位轮播、「为你推荐」横向滑动卡片与「换一批」、「付费节目 · 精品推荐」横幅、「TA 们开始创作新播客」、「宇宙无垠，探索更多分类」收尾、常驻迷你播放条 |
| 2 | `frontend/html/category.html` | 二级 | 「推荐」列表（顶部横向分类卡 + 全部/近期热门 + 只看未订阅 + 播客条目 + 迷你播放条）；**点任意节目直接进 `player.html` 播放该栏目最新一集**，不再单独做栏目详情页 |
| 3 | `frontend/html/search.html` | 自选 | 搜索框 + 返回（无顶栏 / 无 Tab 栏）、搜搜看两列词条、挖分类胶囊、搜索历史（本地存储 + 一键清空）、防抖实时搜索、关键词高亮、分类结果分组、底部迷你播放条（复用全局组件，与其他页面同一套样式） |
| 4 | `frontend/html/subscriptions.html` | 自选 | 我的订阅列表、三种排序、单个取消 / 批量取消订阅 |
| 5 | `frontend/html/profile.html` | 自选 | 用户资料、播放偏好设置、深色模式开关、功能入口、退出登录（点昵称弹出账号菜单） |
| 6 | `frontend/html/player.html` | 自选 | 沉浸式播放：宝丽来封面、波形进度（点击/拖拽/±15·30 秒）、倍速与循环设置、收藏点赞分享、播放列表抽屉、订阅栏目；**全站所有单集入口都跳到这一页**，按 `?id=` 渲染对应单集，左下「i」弹出单集简介与章节抽屉 |
| 7 | `frontend/html/login.html` | 自选 | 图形验证码、记住账号、密码可见性、表单级校验、登录后跳转回原页面 |
| 8 | `frontend/html/register.html` | 自选 | 7 字段表单校验、实时密码强度条、协议勾选、注册即登录；邮箱 / 手机号并排、整页压到一屏 |
| 9 | `frontend/html/admin.html` | 后台 | **电脑端**宽屏布局（左导航 + 右内容）：仪表盘 4 图表 + 三实体（播客 / 单集 / 用户）完整 CRUD、搜索、分页、状态筛选，数据取自 SQLite 真实库，仅管理员可进 |

> 迷你播放条（`frontend/js/common.js` 的 `niInitPlayerbar()`）出现在首页 / 推荐 / 搜索 / 订阅四页：**播放键可以反复点击，就地播放、暂停**，不跳页；按钮外圈是一圈进度环，蓝色弧长等于已播占比，播完正好绕满一圈；点封面、标题、列表键或空白处才进当前单集的播放页。
>
> 播放条与播放器页**共用 `localStorage` 里的 `ni_playing` 这一份状态**（含进度、暂停标记、倍速、写入时间戳）：播放条点播放后进入播放器就是播放中并接着走，在播放器里暂停后收起，播放条也停在同一秒；反过来同样成立，两边不会各算一套计时。

---

## 四、接口清单（共 28 个接口）

统一返回格式，**HTTP 状态码 + 业务状态码双层校验**：

```json
{ "code": 0, "message": "ok", "data": { } }
```

- `code: 0` 表示成功，非 0 表示业务失败；`code: 401` 表示未登录或登录已过期。
- 需登录接口通过请求头 `Authorization: Bearer <token>` 鉴权，token 有效期 8 小时。

### 4.1 公开接口（7 个）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/recommend` | 首页聚合数据，返回 `banners` / `categories` / `podcasts` 三块 |
| GET | `/api/podcasts` | 栏目列表，支持 `page` / `size` / `kw` / `category`，按订阅数降序 |
| GET | `/api/podcasts/:id` | 栏目详情（含该栏目下已过审的单集列表） |
| GET | `/api/episodes` | 单集列表（**仅返回已过审**），支持 `page` / `size` / `kw` / `podcastId` / `category`，按发布时间降序 |
| GET | `/api/episodes/:id` | 单集详情（含章节、评论） |
| GET | `/api/search?kw=` | 全局搜索（栏目 + 单集，返回分组结果与关键词高亮标记） |
| GET | `/api/categories` | 分类列表 |

> 覆盖任务书要求的「**列表、详情、搜索**」三类接口。

> **「主数据由 JSON 驱动」怎么落地（路径 A 说明）**
>
> 任务书要求列表页、详情页由 JSON 驱动。本项目选路径 A，数据源是
> `backend/database/xiaoyuzhou.db`（SQLite），**所有接口的响应体都是 JSON**，
> 列表与详情的渲染完全由接口返回的 JSON 决定，前端没有硬编码任何一条业务数据。
>
> `data/*.json` 只是**建库时的种子数据**：`node backend/database/init-db.js`
> 读这 4 个文件生成 `seed.sql`，再由 SQLite 导入。运行阶段不再读 JSON 文件。
> 这样既有 JSON 驱动的数据流，又能支持分页、搜索、状态筛选与后台权限校验——
> 如果改成路径 C 让前端直接 fetch 静态 JSON，这三件事都做不了。

### 4.2 账号接口（2 个）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/user/login` | 登录，返回 `{ token, expireIn, user }`；密码以 `scrypt$salt$hash` 形式比对 |
| POST | `/api/user/register` | 注册，成功后**直接下发 token**（注册即登录） |

### 4.3 LLM / RAG 接口（7 个）

| 方法 | 路径 | 鉴权 | 说明 |
| --- | --- | --- | --- |
| POST | `/api/ai/summary` | 否 | 传入 `episodeId` 生成单集智能摘要；无 key 时降级为本地摘要 |
| GET | `/api/ai/health` | 否 | 知识库状态：`llmReady` / 文档数 / 切片数 / 已向量化数 |
| POST | `/api/ai/chat` | 否 | **RAG 问答**：问题向量化 → 余弦 Top-K → 拼提示词 → 大模型 → 返回 `answer` + `sources` |
| POST | `/api/ai/kb/upload` | 管理员 | `multipart/form-data` 上传 TXT / PDF（≤10MB），解析 → 切分 → 向量化入库 |
| GET | `/api/ai/kb/docs` | 管理员 | 知识库文档分页列表，支持 `kw` 搜索 |
| GET | `/api/ai/kb/docs/:id/chunks` | 管理员 | 查看某文档的切片内容与是否已向量化 |
| DELETE | `/api/ai/kb/docs/:id` | 管理员 | 删除文档，级联删除其全部切片 |

**RAG 实现要点**：

- 切分：按约 500 字滑动窗口，相邻片段重叠 50 字，优先在句号 / 换行处断开；
- 向量：调用硅基流动 `/v1/embeddings`（默认 `BAAI/bge-m3`），向量以 JSON 存在 `ni_kb_chunk.ni_embedding`；
- 检索：问题向量与切片向量做余弦相似度，取 Top-K（默认 4）；无向量时自动降级为中文 2-gram 关键词匹配；
- 生成：系统提示词限定「只依据检索资料回答、标注 `[资料n]` 引用、资料不足就说不知道」；
- 留证：终端打印 `[ai] 知识库上传成功…`、`[ai] 问答完成：mode=llm topK=4 耗时…`。

### 4.4 需登录接口（4 个）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/user/profile` | 当前用户资料 + 收听统计 |
| GET | `/api/user/subscriptions` | 我的订阅列表 |
| POST | `/api/user/subscriptions` | 新增订阅，body `{ podcastId }` |
| DELETE | `/api/user/subscriptions/:podcastId` | 取消订阅 |

### 4.5 后台接口（8 个）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/admin/stat/overview` | 仪表盘统计：汇总数字 + 按栏目 / 按分类 / 近 7 日趋势 + 审核状态分布 |
| GET | `/api/admin/podcasts` | 栏目分页列表，支持 `kw` |
| POST | `/api/admin/podcasts` | 新增栏目 |
| PUT | `/api/admin/podcasts/:id` | 修改栏目 |
| DELETE | `/api/admin/podcasts/:id` | 删除栏目 |
| GET | `/api/admin/episodes` | 单集分页列表（**含待审单集**），支持 `kw` / `status` |
| POST/PUT/DELETE | `/api/admin/episodes...` | 单集增删改，`PUT` 可改审核状态 |
| GET/POST/PUT/DELETE | `/api/admin/users...` | 用户增删改查（当前登录账号自身不可删除） |

> 三个实体（`ni_podcast` / `ni_episode` / `ni_user`）共用同一套 CRUD 路由，通过实体名段分发，实现搜索、分页、状态筛选与未登录拦截。

### 4.6 接口自测

```bash
node backend/api-test.js
```

覆盖登录鉴权、分页搜索、CRUD、401 拦截、统计等 30 项断言，全部通过后输出汇总。

---

## 五、任务书要求对照

| # | 要求 | 实现情况 |
| --- | --- | --- |
| 1 | 前台页面 ≥ 8 个 | ✅ **10 个**（见第三节） |
| 2 | 前端接口 ≥ 5 个，含列表 / 详情 / 搜索 | ✅ **14 个前台接口**，RESTful 风格，统一 `{code,message,data}` |
| 3 | JS 效果 ≥ 6 个，且 ≥ 3 种类型 | ✅ 见 5.1，共 **13 个**，覆盖 8 种类型 |
| 4 | 动画 ≥ 3 处，且 ≥ 2 种 | ✅ 见 5.2，共 **11 处**，覆盖 CSS 关键帧动画 / CSS 过渡 / JS 逐帧绘制 3 种（全站 8 个 `@keyframes`、94 处 `transition`） |
| 5 | 登录注册：表单校验 + token 保持 + 密码加密或验证码（至少 1 项） | ✅ **全部实现**：前后端双重格式校验、图形验证码、`crypto.scryptSync` 加盐哈希、localStorage 持久化 token、失效自动跳登录并回跳原页面 |
| 6 | 后台 ≥ 3 个实体，全 CRUD + 搜索 + 分页 + 未登录拦截 | ✅ 播客 / 单集 / 用户三实体，均含增删改查、关键词搜索、分页、状态筛选；未登录一律 `401` 并跳转登录页 |
| 7 | 后台仪表盘图表由真实数据驱动 | ✅ 4 张图全部读 `/api/admin/stat/overview`，**Canvas 2D 手写绘制**（柱状图 / 环形图 / 折线图）+ 进度条，无图表库 |
| 8 | 至少 1 项 LLM 功能 | ✅ **知识库管理（RAG）**：TXT/PDF 上传解析 → 切分 → 向量化 → Top-K 检索 → 大模型生成 + 引用来源（`/api/ai/chat`）；另有单集 AI 摘要。均支持真实大模型与本地降级双模式 |
| 9 | 类名 / 变量 / 函数 / 表名以 `ni_` 开头 | ✅ 全项目统一：CSS class / id `ni_xxx`、CSS 变量 `--ni_xxx`、JS 常量 `ni_XXX`、函数 `ni_Xxx`、表名 `ni_user` 等 |
| 10 | 根目录有 `AGENTS.md` | ✅ 见 `AGENTS.md` |
| 11 | 文件头注释含姓名、学号、时间、大模型 | ✅ 所有 HTML / CSS / JS / SQL 文件头部注释齐备 |
| 12 | 资源全本地，禁用 CDN | ✅ 零外链。图标为**内联 SVG**，图片为本地 SVG，字体为项目自带的 **woff2 子集文件**（`frontend/fonts/`，思源黑体 OFL 授权，常规 + 粗体各约 165KB） |
| 13 | 前端原生技术，禁用框架类库 | ✅ 前端无 Bootstrap / Vue / React / jQuery、无构建工具；后端仅在 LLM 实验中使用 Express / multer / pdf-parse / dotenv 四个服务端依赖 |

### 5.1 JS 效果清单（14 个 / 9 种类型）

| 类型 | 效果 | 位置 |
| --- | --- | --- |
| 轮播 | Banner 自动轮播 + 指示点切换 | 首页 |
| 滚动监听 | 页面向下滚动 40px 后页头大标题收起，切换为居中标题 + 搜索图标 | 首页 |
| Tab 切换 | 分类胶囊筛选、单集状态筛选 chips | 首页 / 后台 |
| 防抖搜索 | 输入 300ms 防抖后请求接口 | 搜索 / 后台 |
| 列表刷新 | 「为你推荐」换一批轮换渲染 | 首页 |
| 拖拽交互 | 播放进度条拖拽跳转、AI 悬浮球拖动并记忆位置 | 播放器 / 全站浏览页 |
| 抽屉面板 | 播放列表 / 单集简介抽屉开关、章节点击跳转 | 播放器 |
| 批量操作 | 订阅多选批量取消 | 订阅管理 |
| 分页控件 | 上一页 / 页码 / 下一页，带省略号 | 后台三列表 |
| 弹窗表单 | 新建 / 编辑弹窗、删除二次确认 | 后台 |
| Canvas 绘图 | 手写柱状图 / 环形图 / 折线图 | 后台仪表盘 |
| 数字滚动 | 统计数字 easeOutCubic 递增动画 | 后台仪表盘 |
| 密码强度 | 实时强度条 + 等级色变化 | 注册页 |
| 快捷键 | 空格键播放 / 暂停 | 播放器 |

### 5.2 动画清单（10 处 / 4 种）

| 动画 | 类型 | 位置 |
| --- | --- | --- |
| AI 悬浮球上下漂浮与光环（`ni_vv_float`，3.2s 无限循环） | CSS `@keyframes` | 全站浏览页 |
| 验证码字符随机角度抖动（`ni_login_captcha_flash`） | CSS `@keyframes` | 登录 / 注册 |
| 表单错误整体抖动（`ni_login_shake`） | CSS `@keyframes` | 登录 / 注册 |
| 弹窗遮罩淡入（`ni_admin_fade`）+ 弹窗弹出（`ni_admin_pop`） | CSS `@keyframes` | 后台 |
| 加载态图标旋转（`ni_admin_rotate`） | CSS `@keyframes` | 后台 / 列表页 |
| 卡片悬停上浮 + 阴影加深 | CSS `transition` | 全站 |
| 按钮 / 胶囊 / 播放键按下缩放与变色 | CSS `transition` | 全站 |
| 点击「换一批」按钮箭头旋转 180° | CSS `transform` + `transition` | 首页 |
| Canvas 图表逐帧绘制入场 | JS `requestAnimationFrame` | 后台仪表盘 |
| 统计数字 easeOutCubic 递增 | JS `requestAnimationFrame` | 后台仪表盘 |

---

## 六、数据库设计

共 9 张表，全部以 `ni_` 前缀命名：

| 表名 | 说明 | 字段数 |
| --- | --- | --- |
| `ni_user` | 用户（含管理员），密码字段存 `scrypt$salt$hash` | 14 |
| `ni_category` | 分类 | 3 |
| `ni_podcast` | 栏目（播客节目） | 10 |
| `ni_podcast_category` | 栏目 ↔ 分类多对多关联 | 2 |
| `ni_episode` | 单集，含审核状态 `ni_status` | 16 |
| `ni_comment` | 评论，按点赞数排序展示 | 8 |
| `ni_subscription` | 用户订阅关系，防止重复订阅 | 4 |
| `ni_kb_doc` | 知识库文档：文件名 / 类型 / 大小 / 切片数 / 上传人（LLM 实验） | 9 |
| `ni_kb_chunk` | 知识库切片：正文 + 向量 JSON，随文档级联删除（LLM 实验） | 6 |

初始数据量：用户 2 个、栏目 15 个、单集 20 条、分类 5 个、评论 34 条、订阅 2 条；知识库文档 1 篇 / 切片 1 个。

### 6.1 安全设计

- **密码存储**：`crypto.scryptSync(password, salt, 32)`，随机 16 字节 salt（hex 编码），存为 `scrypt$salt$hash` 三段式字符串，**不存明文**；校验时用 `crypto.timingSafeEqual` 比对，防时序攻击。
- **会话管理**：登录成功后用 `crypto.randomBytes(24)` 生成 48 位十六进制 token 存内存 `Map`，8 小时过期，服务重启后需重新登录（教学项目取舍，见 `AGENTS.md`）。
- **SQL 注入**：全部使用 `db.prepare(...)` 参数化查询，无字符串拼接 SQL。
- **路径穿越**：静态资源仅由 `express.static` 托管 `frontend/` 目录，`backend/`、`data/` 等项目根目录其他内容不对外暴露。

---

## 七、命名规范

| 对象 | 规则 | 示例 |
| --- | --- | --- |
| 数据库表 | `ni_` + 小写下划线 | `ni_episode` |
| 数据库字段 | `ni_` + 小写下划线 | `ni_episode_id` |
| HTML class / id | `ni_` + 下划线分隔 | `.ni_episode_card`、`#ni_epSearch` |
| CSS 变量 | `--ni_` + 下划线分隔 | `--ni_color_primary` |
| JS 全局常量 | `ni_` + 大写 | `ni_ADMIN_STATUS` |
| JS 函数 / 变量 | `ni` + 驼峰 | `niFetchEpisodes()`、`niAdminState` |

---

## 八、已知限制

1. **登录态存内存**：服务重启后所有 token 失效，需重新登录。教学项目为保持零依赖，未引入外部会话存储。
2. **`node:sqlite` 为实验性模块**：Node.js 22 启动时会打印 `ExperimentalWarning`，不影响功能；Node.js 24+ 已稳定。
3. **未做并发压测**：`DatabaseSync` 为同步 API，适合教学与小规模演示，不适合高并发场景。
4. **无音视频文件**：播放器为**进度模拟**（定时器推进 + 拖拽跳转），未接入真实音频流，避免仓库体积过大。

---

## 九、开发约定

项目开发约定、技术栈硬性约束、常见坑位（含 Windows 下 Node 路径、端口占用处理、Canvas 尺寸依赖容器等）与改动自检清单，见根目录 **[`AGENTS.md`](./AGENTS.md)**。

---

# webProject_niziwei

#### 介绍
{**以下是 Gitee 平台说明，您可以替换此简介**
Gitee 是 OSCHINA 推出的基于 Git 的代码托管平台（同时支持 SVN）。专为开发者提供稳定、高效、安全的云端软件开发协作平台
无论是个人、团队、或是企业，都能够用 Gitee 实现代码托管、项目管理、协作开发。企业项目请看 [https://gitee.com/enterprises](https://gitee.com/enterprises)}

#### 软件架构
软件架构说明


#### 安装教程

1.  xxxx
2.  xxxx
3.  xxxx

#### 使用说明

1.  xxxx
2.  xxxx
3.  xxxx

#### 参与贡献

1.  Fork 本仓库
2.  新建 Feat_xxx 分支
3.  提交代码
4.  新建 Pull Request


#### 特技

1.  使用 Readme\_XXX.md 来支持不同的语言，例如 Readme\_en.md, Readme\_zh.md
2.  Gitee 官方博客 [blog.gitee.com](https://blog.gitee.com)
3.  你可以 [https://gitee.com/explore](https://gitee.com/explore) 这个地址来了解 Gitee 上的优秀开源项目
4.  [GVP](https://gitee.com/gvp) 全称是 Gitee 最有价值开源项目，是综合评定出的优秀开源项目
5.  Gitee 官方提供的使用手册 [https://gitee.com/help](https://gitee.com/help)
6.  Gitee 封面人物是一档用来展示 Gitee 会员风采的栏目 [https://gitee.com/gitee-stars/](https://gitee.com/gitee-stars/)

