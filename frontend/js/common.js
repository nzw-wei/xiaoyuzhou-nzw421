/* ================================================================
 * common.js —— 公共交互逻辑（所有页面共用）
 * 项目：小宇宙 App 模仿（网页设计与开发三级项目）
 * 作者：倪紫微    学号：24002120421
 * 本次修改：2026-12-09 | 大模型：Kimi-K3.1-Pro
 * 创建时间：2026-10-12 10:15
 * 最后修改：2026-12-04 17:35（播放条播放键改为就地播放，外圈加进度环）
 *
 * 包含：
 *   一、Toast 提示
 *   二、顶部导航高亮 + 登录状态渲染
 *   三、登录态管理（token 读写、退出登录、管理员页面限制）
 *   四、主题切换（深色 / 浅色）
 *   五、全站页脚渲染
 *   六、订阅管理（仅登录后可用，游客统一提示登录 / 注册）
 *   七、滚动淡入（IntersectionObserver）
 *   八、全局事件委托
 *   九、迷你播放条（全局复用）
 *   十、AI 知识库悬浮球（vv 星球，可拖动）
 * ================================================================ */

/* ---------------- localStorage 键名常量 ---------------- */
const ni_KEY_TOKEN = 'ni_token';
const ni_KEY_USER = 'ni_user';
const ni_KEY_THEME = 'ni_theme';
const ni_KEY_PLAYING = 'ni_playing';
const ni_KEY_SPEED = 'ni_pl_speed';
const ni_KEY_SEARCH_HISTORY = 'ni_search_history';
const ni_KEY_SUBSCRIBE = 'ni_subscribe_cache';

/* ----------------------------------------------------------------
 * 一、Toast 轻提示
 * ---------------------------------------------------------------- */
let ni_ToastTimer = null;

function ni_ShowToast(ni_Message, ni_Duration = 1800) {
  let ni_Toast = document.querySelector('.ni_toast');
  if (!ni_Toast) {
    ni_Toast = document.createElement('div');
    ni_Toast.className = 'ni_toast';
    document.body.appendChild(ni_Toast);
  }
  ni_Toast.textContent = ni_Message;
  /* 强制重排，保证过渡动画触发 */
  void ni_Toast.offsetWidth;
  ni_Toast.classList.add('ni_toast_show');

  clearTimeout(ni_ToastTimer);
  ni_ToastTimer = setTimeout(function () {
    ni_Toast.classList.remove('ni_toast_show');
  }, ni_Duration);
}

/* ----------------------------------------------------------------
 * 二、顶部导航高亮 + 登录状态渲染
 * ----------------------------------------------------------------
 * 每个页面的 <a class="ni_nav_link"> 带 data-ni_nav="index" 等键值，
 * 本函数读当前文件名，映射成键值后给对应链接加高亮类。
 * ---------------------------------------------------------------- */
function ni_InitNav() {
  const ni_Links = document.querySelectorAll('.ni_nav_link');
  if (!ni_Links.length) return;

  const ni_PathParts = window.location.pathname.split('/');
  let ni_CurrentPage = ni_PathParts[ni_PathParts.length - 1] || 'index.html';
  if (!ni_CurrentPage) ni_CurrentPage = 'index.html';

  /* 页面 → 导航键值 */
  const ni_PageMap = {
    'index.html': 'index',
    'category.html': 'category',
    'search.html': 'search',
    'subscriptions.html': 'sub',
    'profile.html': 'mine',
    'player.html': 'mine',
    'admin.html': 'admin',
    'login.html': '',
    'register.html': ''
  };

  const ni_ActiveKey = ni_PageMap[ni_CurrentPage] || '';

  ni_Links.forEach(function (ni_Link) {
    const ni_Key = ni_Link.getAttribute('data-ni_nav');
    ni_Link.classList.toggle('ni_nav_link_active', ni_Key === ni_ActiveKey);
  });
}

/* 渲染顶栏右上角的登录状态 */
function ni_RenderNavUser() {
  const ni_Wrap = document.querySelector('#ni_navUser');
  if (!ni_Wrap) return;

  const ni_User = ni_GetUser();

  if (ni_User) {
    const ni_Avatar = ni_User.avatar || '../images/avatar-user.svg';
    const ni_UserHome = ni_User.role === 'admin' ? 'admin.html' : 'profile.html';
    const ni_UserTitle = ni_User.role === 'admin' ? '管理员后台' : '进入个人中心';
    ni_Wrap.innerHTML =
      '<a class="ni_nav_user" href="' + ni_UserHome + '" title="' + ni_UserTitle + '">' +
      '<span class="ni_nav_avatar"><img src="' + ni_EscapeHtml(ni_Avatar) + '" alt="头像"></span>' +
      '<span class="ni_nav_uname">' + ni_EscapeHtml(ni_User.nickname || ni_User.userId) + '</span>' +
      '</a>' +
      '<button class="ni_nav_btn" type="button" data-ni_action="logout" aria-label="退出登录" title="退出登录">' +
      '<svg class="ni_nav_icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
      '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>' +
      '</svg></button>';
  } else {
    ni_Wrap.innerHTML =
      '<a class="ni_nav_user" href="login.html">' +
      '<svg class="ni_nav_icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
      '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>' +
      '<span class="ni_nav_uname">登录 / 注册</span>' +
      '</a>';
  }
}

/* ----------------------------------------------------------------
 * 三、登录态管理
 * ---------------------------------------------------------------- */

function ni_GetToken() {
  try {
    return localStorage.getItem(ni_KEY_TOKEN) || '';
  } catch (ni_e) {
    return '';
  }
}

function ni_GetUser() {
  try {
    const ni_Raw = localStorage.getItem(ni_KEY_USER);
    return ni_Raw ? JSON.parse(ni_Raw) : null;
  } catch (ni_e) {
    return null;
  }
}

/* 保存登录结果 */
function ni_SaveAuth(ni_Token, ni_User) {
  try {
    localStorage.setItem(ni_KEY_TOKEN, ni_Token);
    localStorage.setItem(ni_KEY_USER, JSON.stringify(ni_User));
  } catch (ni_e) {
    /* 忽略隐私模式下的写入异常 */
  }
}

/* 清除登录态 */
function ni_ClearAuth() {
  try {
    localStorage.removeItem(ni_KEY_TOKEN);
    localStorage.removeItem(ni_KEY_USER);
  } catch (ni_e) {
    /* 忽略 */
  }
}

/* 是否已登录 */
function ni_IsLoggedIn() {
  return !!ni_GetToken();
}

function ni_IsAdmin() {
  const ni_User = ni_GetUser();
  return ni_IsLoggedIn() && !!ni_User && ni_User.role === 'admin';
}

/* 管理员登录后仅使用后台，访问其他页面时直接送回后台。 */
function ni_EnforceAdminPage() {
  if (!ni_IsAdmin()) return true;
  const ni_Page = window.location.pathname.split('/').pop() || 'index.html';
  if (ni_Page === 'admin.html') return true;
  window.location.replace('admin.html');
  return false;
}

/* 当前页面地址用于登录 / 注册成功后回跳。 */
function ni_GetAuthRedirect() {
  const ni_Page = window.location.pathname.split('/').pop() || 'index.html';
  return ni_Page + window.location.search + window.location.hash;
}

function ni_CloseLoginPrompt() {
  const ni_OldPrompt = document.querySelector('#ni_authPrompt');
  if (ni_OldPrompt) ni_OldPrompt.remove();
}

/* 游客进行账户操作时，提供登录与注册两个明确入口。 */
function ni_ShowLoginPrompt(ni_Action) {
  ni_CloseLoginPrompt();
  const ni_Redirect = encodeURIComponent(ni_GetAuthRedirect());
  const ni_Overlay = document.createElement('div');
  ni_Overlay.className = 'ni_auth_mask';
  ni_Overlay.id = 'ni_authPrompt';
  ni_Overlay.innerHTML =
    '<section class="ni_auth_dialog" role="dialog" aria-modal="true" aria-labelledby="ni_authTitle">' +
      '<button class="ni_auth_close" type="button" data-ni_auth_close aria-label="关闭登录提示">&times;</button>' +
      '<h2 class="ni_auth_title" id="ni_authTitle">登录后继续</h2>' +
      '<p class="ni_auth_desc">' + ni_EscapeHtml(ni_Action || '使用此功能') + '需要登录账号，登录或注册成功后即可继续。</p>' +
      '<div class="ni_auth_actions">' +
        '<a class="ni_auth_btn ni_auth_btn_primary" href="login.html?redirect=' + ni_Redirect + '">去登录</a>' +
        '<a class="ni_auth_btn ni_auth_btn_secondary" href="register.html?redirect=' + ni_Redirect + '">去注册</a>' +
      '</div>' +
      '<button class="ni_auth_cancel" type="button" data-ni_auth_close>暂不登录，继续浏览</button>' +
    '</section>';
  ni_Overlay.addEventListener('click', function (ni_Event) {
    if (ni_Event.target === ni_Overlay || ni_Event.target.closest('[data-ni_auth_close]')) {
      ni_CloseLoginPrompt();
    }
  });
  ni_Overlay.addEventListener('keydown', function (ni_Event) {
    if (ni_Event.key === 'Escape') ni_CloseLoginPrompt();
  });
  document.body.appendChild(ni_Overlay);
  const ni_LoginLink = ni_Overlay.querySelector('.ni_auth_btn_primary');
  if (ni_LoginLink) ni_LoginLink.focus();
}

function ni_RequireLogin(ni_Action) {
  if (ni_IsLoggedIn()) return true;
  ni_ShowLoginPrompt(ni_Action);
  return false;
}

/* ----------------------------------------------------------------
 * 四、主题切换
 * ---------------------------------------------------------------- */
function ni_GetTheme() {
  try {
    return localStorage.getItem(ni_KEY_THEME) || 'light';
  } catch (ni_e) {
    return 'light';
  }
}

function ni_ApplyTheme(ni_Theme) {
  const ni_IsDark = ni_Theme === 'dark';
  document.body.classList.toggle('ni_theme_dark', ni_IsDark);
  /* 同步主题切换按钮的无障碍状态 */
  const ni_ThemeBtns = document.querySelectorAll('[data-ni_action="theme"]');
  ni_ThemeBtns.forEach(function (ni_Btn) {
    ni_Btn.setAttribute('aria-pressed', ni_IsDark ? 'true' : 'false');
  });
}

function ni_InitTheme() {
  ni_ApplyTheme(ni_GetTheme());
}

function ni_ToggleTheme() {
  const ni_Next = ni_GetTheme() === 'dark' ? 'light' : 'dark';
  try {
    localStorage.setItem(ni_KEY_THEME, ni_Next);
  } catch (ni_e) {
    /* 忽略 */
  }
  ni_ApplyTheme(ni_Next);
  ni_ShowToast(ni_Next === 'dark' ? '已切换深色模式' : '已切换浅色模式');
}

/* ----------------------------------------------------------------
 * 五、全站页脚渲染
 * ----------------------------------------------------------------
 * 任务书要求每个页面包含「页头 / 主体 / 页脚」三部分。
 * 页脚结构与内容全站一致，故统一由本函数注入到 .ni_footer 容器，
 * 避免 11 个页面各写一份、改一处要改 11 遍。
 * ---------------------------------------------------------------- */
function ni_RenderFooter() {
  const ni_Footer = document.querySelector('#ni_footer');
  if (!ni_Footer) return;

  /* 移动端极简页脚：两行居中灰字，与 global.css「五、页脚」的设计一致 */
  ni_Footer.innerHTML =
    '<p class="ni_footer_copy">© 2026 小宇宙 App 模仿 · 课程作业，仅供学习交流使用</p>' +
    '<p class="ni_footer_meta">倪紫微 24002120421 · 原生 HTML / CSS / JavaScript + Node.js + SQLite</p>';
}

/* ----------------------------------------------------------------
 * 六、订阅管理
 * ----------------------------------------------------------------
 * 本地缓存用于快速判断按钮状态；已登录时以接口为准并同步写回。
 * ---------------------------------------------------------------- */
function ni_GetSubCache() {
  try {
    const ni_Raw = localStorage.getItem(ni_KEY_SUBSCRIBE);
    const ni_Parsed = ni_Raw ? JSON.parse(ni_Raw) : [];
    return Array.isArray(ni_Parsed) ? ni_Parsed : [];
  } catch (ni_e) {
    return [];
  }
}

function ni_SetSubCache(ni_List) {
  try {
    localStorage.setItem(ni_KEY_SUBSCRIBE, JSON.stringify(ni_List));
  } catch (ni_e) {
    /* 忽略 */
  }
}

function ni_IsSubscribed(ni_PodcastId) {
  return ni_IsLoggedIn() && ni_GetSubCache().indexOf(ni_PodcastId) > -1;
}

/* 游客返回 null；登录用户返回 Promise<boolean>（订阅后的状态）。 */
function ni_ToggleSubscription(ni_PodcastId) {
  if (!ni_RequireLogin('订阅或取消订阅播客')) return null;

  const ni_List = ni_GetSubCache();
  const ni_Index = ni_List.indexOf(ni_PodcastId);
  const ni_WillSubscribe = ni_Index === -1;

  /* 先改本地缓存，保证点击立即有反馈 */
  if (ni_WillSubscribe) {
    ni_List.push(ni_PodcastId);
  } else {
    ni_List.splice(ni_Index, 1);
  }
  ni_SetSubCache(ni_List);

  /* 已登录：同步到后端，失败则回滚本地缓存 */
  return ni_ToggleSubscribeApi(ni_PodcastId, ni_WillSubscribe).catch(function (ni_Error) {
    const ni_Rollback = ni_GetSubCache();
    const ni_Idx = ni_Rollback.indexOf(ni_PodcastId);
    if (ni_WillSubscribe && ni_Idx > -1) ni_Rollback.splice(ni_Idx, 1);
    if (!ni_WillSubscribe && ni_Idx === -1) ni_Rollback.push(ni_PodcastId);
    ni_SetSubCache(ni_Rollback);
    throw ni_Error;
  });
}

/* ----------------------------------------------------------------
 * 七、滚动淡入（IntersectionObserver）
 * ----------------------------------------------------------------
 * 全局复用一个 observer 实例，支持在异步数据渲染完成后再次调用，
 * 对新增的 .ni_fade_in 元素补挂观察。
 * ---------------------------------------------------------------- */
let ni_ScrollFadeObserver = null;

function ni_InitScrollFade() {
  const ni_Targets = document.querySelectorAll('.ni_fade_in:not(.ni_fade_in_show)');
  if (!ni_Targets.length) return;

  /* 不支持时直接全部显示，保证内容可见 */
  if (!('IntersectionObserver' in window)) {
    ni_Targets.forEach(function (ni_El) {
      ni_El.classList.add('ni_fade_in_show');
    });
    return;
  }

  if (!ni_ScrollFadeObserver) {
    ni_ScrollFadeObserver = new IntersectionObserver(
      function (ni_Entries) {
        ni_Entries.forEach(function (ni_Entry) {
          if (ni_Entry.isIntersecting) {
            ni_Entry.target.classList.add('ni_fade_in_show');
            ni_ScrollFadeObserver.unobserve(ni_Entry.target);
          }
        });
      },
      { threshold: 0.08 }
    );
  }

  ni_Targets.forEach(function (ni_El) {
    /* 已进入视口的元素立即显示，无需等待滚动 */
    const ni_Rect = ni_El.getBoundingClientRect();
    if (ni_Rect.top < window.innerHeight && ni_Rect.bottom > 0) {
      ni_El.classList.add('ni_fade_in_show');
      return;
    }
    ni_ScrollFadeObserver.observe(ni_El);
  });
}

/* ----------------------------------------------------------------
 * 八、公共初始化
 * ---------------------------------------------------------------- */
function ni_InitCommon() {
  ni_InitTheme();
  ni_InitNav();
  ni_RenderNavUser();
  ni_RenderFooter();
  ni_InitScrollFade();

  /* 全局委托：主题切换 / 退出登录 / 返回 / 顶栏搜索 */
  document.addEventListener('click', function (ni_event) {
    const ni_ThemeBtn = ni_event.target.closest('[data-ni_action="theme"]');
    if (ni_ThemeBtn) {
      ni_ToggleTheme();
      return;
    }

    const ni_LogoutBtn = ni_event.target.closest('[data-ni_action="logout"]');
    if (ni_LogoutBtn) {
      ni_ClearAuth();
      ni_RenderNavUser();
      ni_ShowToast('已退出登录');
      const ni_Page = window.location.pathname.split('/').pop();
      /* 后台与个人中心依赖登录态，退出后回首页 */
      if (ni_Page === 'admin.html' || ni_Page === 'profile.html') {
        setTimeout(function () {
          window.location.href = 'index.html';
        }, 600);
      }
      return;
    }

    const ni_BackBtn = ni_event.target.closest('[data-ni_action="back"]');
    if (ni_BackBtn) {
      /* 带 data-ni_back-to 的按钮使用固定返回目标，不依赖浏览历史 */
      const ni_BackTo = ni_BackBtn.getAttribute('data-ni_back-to');
      if (ni_BackTo) {
        window.location.href = ni_BackTo;
      } else if (window.history.length > 1) {
        window.history.back();
      } else {
        window.location.href = 'index.html';
      }
      return;
    }

    const ni_NavSearch = ni_event.target.closest('#ni_navSearch');
    if (ni_NavSearch) {
      window.location.href = 'search.html';
      return;
    }

    /* 全局委托：任何「节目 / 栏目」入口都进播放器，不再有栏目详情页 */
    const ni_OpenPod = ni_event.target.closest('[data-ni_open-pod], [data-ni_open-ep]');
    if (ni_OpenPod) {
      ni_event.preventDefault();
      const ni_EpId = ni_OpenPod.getAttribute('data-ni_open-ep');
      if (ni_EpId) {
        window.location.href = 'player.html?id=' + encodeURIComponent(ni_EpId);
      } else {
        ni_OpenPodcast(ni_OpenPod.getAttribute('data-ni_open-pod'));
      }
    }
  });
}

/* ----------------------------------------------------------------
 * 八-2、打开节目：全站统一进播放器
 * ----------------------------------------------------------------
 * 项目里只保留「播放器」一种单集落地页，栏目（节目）本身不再有
 * 独立详情页。点击节目时直接播放该栏目**最新一集**：
 *   · 列表里已经带了最新单集 id 的，走 data-ni_open-ep 直接跳转；
 *   · 拿不到单集 id 时用这里兜底：查 /api/podcasts/:id，取发布
 *     时间最新的一条，再进 player.html?id=…
 * ---------------------------------------------------------------- */
function ni_OpenPodcast(ni_PodcastId) {
  if (!ni_PodcastId) {
    ni_ShowToast('没有找到这个节目');
    return;
  }

  ni_ShowToast('正在打开节目…', 1200);

  ni_FetchPodcastDetail(ni_PodcastId)
    .then(function (ni_Data) {
      const ni_Episodes = (ni_Data && ni_Data.episodes) || [];
      let ni_Latest = null;

      ni_Episodes.forEach(function (ni_Ep) {
        if (String(ni_Ep.status || 'pass') !== 'pass') return;
        if (!ni_Latest ||
            String(ni_Ep.publishTime || '').localeCompare(String(ni_Latest.publishTime || '')) > 0) {
          ni_Latest = ni_Ep;
        }
      });

      if (!ni_Latest || !ni_Latest.id) {
        ni_ShowToast('这个节目还没有已发布的单集');
        return;
      }

      /* 已经在播这一集（播放器页点栏目名）时不要重复刷新 */
      const ni_Page = window.location.pathname.split('/').pop();
      if (ni_Page === 'player.html' && ni_GetQuery('id') === ni_Latest.id) {
        ni_ShowToast('正在播放该节目的最新一集');
        return;
      }

      window.location.href = 'player.html?id=' + encodeURIComponent(ni_Latest.id);
    })
    .catch(function () {
      ni_ShowToast('打开节目失败，请稍后重试');
    });
}

/* ----------------------------------------------------------------
 * 九、迷你播放条（固定贴 Tab 栏上方，全站统一组件）
 * ----------------------------------------------------------------
 * 数据源按优先级取：
 *   1. localStorage 的 ni_playing —— 播放器页在进入、切换单集、播放、
 *      暂停、拖动进度时都会写入，所以「在播放器里切到哪一集，回到列表页
 *      时播放条显示的就是哪一集」，封面 / 标题 / 时长都与那一集一致；
 *   2. GET /api/recommend 的 home.player —— 从未播放过时的默认展示，
 *      数据同样由后端按 episodeId 查库拼装，图文一一对应。
 *
 * 交互：
 *   · 播放键 —— 就地播放 / 暂停，不跳页；进度按真实时间推进并写回
 *     localStorage 的 ni_playing，回到播放页 / 个人页时数据是连续的；
 *   · 封面、标题、列表键、整条空白处 —— 进入当前这一集的播放页。
 * 播放键外面套一圈进度环：浅灰是轨道，蓝色弧长 = 已播占比，
 * 播完时正好绕满一整圈。
 * ---------------------------------------------------------------- */

/* 当前播放条展示的数据 */
let ni_PlayerbarData = null;

/* 进度环：半径 15.6（SVG 34×34），周长即弧长基准 */
const ni_PB_RING_RADIUS = 15.6;
const ni_PB_RING_LEN = 2 * Math.PI * ni_PB_RING_RADIUS;

/* 播放条只负责按 ni_playing 刷新画面，进度本身由 ni_playing 推算 */
let ni_PlayerbarTimer = null;
let ni_PlayerbarSaveTick = 0;

/* 播放条 Canvas 波形动画的帧句柄（同一时刻只保留一个循环） */
let ni_PlayerbarWaveFrame = 0;

/* ----------------------------------------------------------------
 * 9-1、统一播放状态：ni_playing 是唯一数据源
 * ----------------------------------------------------------------
 * 每条播放状态都带 updatedAt（写入那一刻的时间戳）和 speed（倍速）。
 * 读取时把「写入时的进度」加上「从 updatedAt 到现在的真实流逝」，
 * 就得到此刻的进度。播放条与播放页共用这一套换算，因此：
 *   · 列表页播放条播到第 10 秒 → 进入播放页正好从第 10 秒继续；
 *   · 播放页播到第 10 秒 → 收起回列表，播放条也从第 10 秒接着走；
 *   · 任何一边暂停，另一边读到的也是暂停态，不会各算一套计时器。
 * ---------------------------------------------------------------- */

/* 播放页设置过的倍速，播放条沿用，保证两边推进速度一致 */
function ni_GetPlaySpeed() {
  const ni_Speed = Number(localStorage.getItem(ni_KEY_SPEED));
  return ni_Speed > 0 ? ni_Speed : 1;
}

/* 把 ni_playing 换算成「此刻」的状态；没有播放记录时返回 null */
function ni_ResolvePlaying(ni_Raw) {
  let ni_State = ni_Raw;
  if (ni_State === undefined) ni_State = ni_GetPlaying();
  if (!ni_State || !ni_State.episodeId) return null;

  const ni_Duration = Number(ni_State.duration) || 0;
  const ni_Speed = Number(ni_State.speed) > 0 ? Number(ni_State.speed) : 1;
  const ni_Paused = ni_State.paused !== false;
  let ni_Current = Number(ni_State.currentTime) || 0;

  if (!ni_Paused) {
    const ni_From = Number(ni_State.updatedAt) || 0;
    if (ni_From > 0) ni_Current += Math.max(0, Date.now() - ni_From) / 1000 * ni_Speed;
    if (ni_Duration > 0) ni_Current = Math.min(ni_Duration, ni_Current);
  }

  return {
    episodeId: ni_State.episodeId,
    title: ni_State.title || '',
    podcastName: ni_State.podcastName || '',
    cover: ni_State.cover || '../images/cover-01.svg',
    currentTime: Math.max(0, ni_Current),
    duration: ni_Duration,
    paused: ni_Paused,
    speed: ni_Speed,
    updatedAt: Number(ni_State.updatedAt) || 0
  };
}

/* 把此刻的状态写回 ni_playing，并盖上时间戳（播放页 / 播放条共用） */
function ni_WritePlaying(ni_Patch) {
  const ni_Base = ni_ResolvePlaying() || {};
  const ni_Next = Object.assign({}, ni_Base, ni_Patch || {});

  const ni_Duration = Number(ni_Next.duration) || 0;
  let ni_Current = Number(ni_Next.currentTime) || 0;
  ni_Current = Math.max(0, ni_Duration > 0 ? Math.min(ni_Duration, ni_Current) : ni_Current);

  ni_SavePlaying({
    episodeId: ni_Next.episodeId || '',
    title: ni_Next.title || '',
    podcastName: ni_Next.podcastName || '',
    cover: ni_Next.cover || '../images/cover-01.svg',
    currentTime: Math.round(ni_Current * 10) / 10,
    duration: ni_Duration,
    paused: ni_Next.paused !== false,
    speed: Number(ni_Next.speed) > 0 ? Number(ni_Next.speed) : 1,
    updatedAt: Date.now()
  });

  return ni_ResolvePlaying();
}

function ni_FormatPlayerTime(ni_Sec) {
  const ni_Total = Math.max(0, Math.floor(Number(ni_Sec) || 0));
  const ni_Min = Math.floor(ni_Total / 60);
  const ni_Sec2 = ni_Total % 60;
  const ni_Pad = function (ni_n) { return ni_n < 10 ? '0' + ni_n : String(ni_n); };
  return ni_Pad(ni_Min) + ':' + ni_Pad(ni_Sec2);
}

/* 组装播放条数据：本地播放状态优先，推荐默认兜底 */
function ni_BuildPlayerbarData(ni_Fallback) {
  const ni_Playing = ni_ResolvePlaying();
  if (ni_Playing) {
    return {
      episodeId: ni_Playing.episodeId,
      title: ni_Playing.title,
      podcastName: ni_Playing.podcastName,
      cover: ni_Playing.cover,
      progress: ni_Playing.currentTime,
      duration: ni_Playing.duration,
      paused: ni_Playing.paused
    };
  }
  return ni_Fallback || null;
}

/* 播放键图标：暂停中显示三角，播放中显示双竖条 */
function ni_PlayerbarPlayIcon(ni_Paused) {
  return ni_Paused
    ? '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9 6v12l9-6z"/></svg>'
    : '<svg viewBox="0 0 24 24" fill="currentColor">' +
        '<rect x="7.4" y="6" width="3.4" height="12" rx="1.1"/>' +
        '<rect x="13.2" y="6" width="3.4" height="12" rx="1.1"/>' +
      '</svg>';
}

/* 进度环：浅灰轨道整圈，蓝色弧从 12 点方向开始顺时针增长 */
function ni_PlayerbarRingMarkup() {
  /* 首帧就按当前进度画好，避免插入 DOM 后再补值产生一段 0 → 当前 的扫动 */
  const ni_D = Number(ni_PlayerbarData && ni_PlayerbarData.duration) || 0;
  const ni_C = Number(ni_PlayerbarData && ni_PlayerbarData.progress) || 0;
  const ni_P = ni_D > 0 ? Math.max(0, Math.min(1, ni_C / ni_D)) : 0;
  const ni_Shown = ni_P <= 0 ? 0.015 : ni_P;
  const ni_Offset = (ni_PB_RING_LEN * (1 - ni_Shown)).toFixed(2);

  return '<svg class="ni_playerbar_ring" viewBox="0 0 34 34" aria-hidden="true" focusable="false">' +
      '<circle class="ni_playerbar_ring_track" cx="17" cy="17" r="' + ni_PB_RING_RADIUS + '"/>' +
      '<circle class="ni_playerbar_ring_fill" cx="17" cy="17" r="' + ni_PB_RING_RADIUS + '" ' +
        'stroke-dasharray="' + ni_PB_RING_LEN.toFixed(2) + '" ' +
        'stroke-dashoffset="' + ni_Offset + '"/>' +
    '</svg>';
}

function ni_InitPlayerbar() {
  const ni_Host = document.querySelector('#ni_playerBar');
  if (!ni_Host) return;

  /* 进入播放页：封面 / 标题 / 列表键 / 整条空白处都走这里 */
  function ni_Go(ni_Ev) {
    if (ni_Ev) {
      ni_Ev.preventDefault();
      ni_Ev.stopPropagation();
    }
    if (!ni_PlayerbarData || !ni_PlayerbarData.episodeId) return;
    window.location.href = 'player.html?id=' + encodeURIComponent(ni_PlayerbarData.episodeId);
  }

  function ni_TitleText() {
    const ni_P = ni_PlayerbarData || {};
    return (ni_P.podcastName ? ni_P.podcastName + ' | ' : '') + (ni_P.title || '');
  }

  function ni_PercentOf() {
    const ni_D = Number(ni_PlayerbarData && ni_PlayerbarData.duration) || 0;
    const ni_C = Number(ni_PlayerbarData && ni_PlayerbarData.progress) || 0;
    if (ni_D <= 0) return 0;
    return Math.max(0, Math.min(1, ni_C / ni_D));
  }

  /* 只刷新会变的部分：图标、时间、进度环，不重建 DOM */
  function ni_Paint() {
    if (!ni_PlayerbarData) return;

    const ni_Btn = ni_Host.querySelector('.ni_playerbar_play');
    if (ni_Btn) {
      /* 图标只在「播放 / 暂停」真正切换时替换。
       * 之前每 250ms 无条件重写 innerHTML，正在播放时图标节点会被反复替换：
       * 用户按下鼠标（mousedown）到松开（mouseup）之间只要跨过一次重绘，
       * 两个事件的目标就不是同一个节点，浏览器不会派发 click，
       * 表现就是「点了播放之后，再点没法暂停」。 */
      const ni_PausedKey = ni_PlayerbarData.paused ? '1' : '0';
      if (ni_Btn.getAttribute('data-ni_paused') !== ni_PausedKey) {
        const ni_Icon = ni_Btn.querySelector('.ni_playerbar_icon');
        if (ni_Icon) ni_Icon.innerHTML = ni_PlayerbarPlayIcon(ni_PlayerbarData.paused);
        ni_Btn.setAttribute('data-ni_paused', ni_PausedKey);
      }
      ni_Btn.setAttribute('aria-label', ni_PlayerbarData.paused ? '播放' : '暂停');
      ni_Btn.setAttribute('aria-pressed', ni_PlayerbarData.paused ? 'false' : 'true');
    }

    const ni_Time = ni_Host.querySelector('.ni_playerbar_time');
    if (ni_Time) {
      ni_Time.textContent =
        ni_FormatPlayerTime(ni_PlayerbarData.progress) + '/' + ni_FormatPlayerTime(ni_PlayerbarData.duration);
    }

    const ni_Fill = ni_Host.querySelector('.ni_playerbar_ring_fill');
    if (ni_Fill) {
      const ni_P = ni_PercentOf();
      /* 0% 时也留一小段蓝色圆头，就是截图上那颗蓝色小块 */
      const ni_Shown = ni_P <= 0 ? 0.015 : ni_P;
      ni_Fill.setAttribute('stroke-dashoffset', (ni_PB_RING_LEN * (1 - ni_Shown)).toFixed(2));
      ni_Fill.classList.toggle('ni_playerbar_ring_done', ni_P >= 0.999);
    }
  }

  /* 写回 localStorage：播放页、个人页「继续收听」都读这份数据 */
  function ni_Persist(ni_Patch) {
    if (!ni_PlayerbarData) return null;
    return ni_WritePlaying(Object.assign({
      episodeId: ni_PlayerbarData.episodeId,
      title: ni_PlayerbarData.title,
      podcastName: ni_PlayerbarData.podcastName,
      cover: ni_PlayerbarData.cover,
      currentTime: ni_PlayerbarData.progress,
      duration: ni_PlayerbarData.duration,
      paused: ni_PlayerbarData.paused !== false,
      speed: ni_GetPlaySpeed()
    }, ni_Patch || {}));
  }

  function ni_StopTimer() {
    if (ni_PlayerbarTimer) {
      clearInterval(ni_PlayerbarTimer);
      ni_PlayerbarTimer = null;
    }
  }

  function ni_StartTimer() {
    ni_StopTimer();
    ni_PlayerbarSaveTick = 0;
    ni_PlayerbarTimer = setInterval(ni_Tick, 250);
  }

  /* 每 250ms 从 ni_playing 推算一次当前进度，画面跟着它走 */
  function ni_Tick() {
    if (!ni_PlayerbarData) return;

    const ni_Now = ni_ResolvePlaying();
    if (!ni_Now || ni_Now.episodeId !== ni_PlayerbarData.episodeId) {
      ni_Sync();
      return;
    }

    ni_PlayerbarData.progress = ni_Now.currentTime;
    ni_PlayerbarData.duration = ni_Now.duration;
    ni_PlayerbarData.paused = ni_Now.paused;

    /* 播完：进度环正好绕满一圈，图标回到三角 */
    if (!ni_Now.paused && ni_Now.duration > 0 && ni_Now.currentTime >= ni_Now.duration - 0.05) {
      ni_PlayerbarData.progress = ni_Now.duration;
      ni_PlayerbarData.paused = true;
      ni_Persist({ currentTime: ni_Now.duration, paused: true });
      ni_StopTimer();
      ni_Paint();
      ni_ShowToast('这一集已经播放完了');
      return;
    }

    if (ni_Now.paused) {
      ni_StopTimer();
      ni_Paint();
      return;
    }

    ni_Paint();

    /* 每 1 秒把推算结果落盘一次，盖上新的时间戳 */
    ni_PlayerbarSaveTick++;
    if (ni_PlayerbarSaveTick % 4 === 0) {
      ni_Persist({ currentTime: ni_Now.currentTime, paused: false });
    }
  }

  /* 播放键：就地播放 / 暂停，不跳页；两种情况都可反复点 */
  function ni_Toggle(ni_Ev) {
    if (ni_Ev) {
      ni_Ev.preventDefault();
      ni_Ev.stopPropagation();
    }
    if (!ni_PlayerbarData || !ni_PlayerbarData.episodeId) return;

    const ni_D = Number(ni_PlayerbarData.duration) || 0;
    /* 以 storage 推算值为准，避免按钮画面和真实进度对不上 */
    const ni_Now = ni_ResolvePlaying();
    const ni_Same = ni_Now && ni_Now.episodeId === ni_PlayerbarData.episodeId;
    let ni_At = ni_Same ? ni_Now.currentTime : (Number(ni_PlayerbarData.progress) || 0);

    if (ni_PlayerbarData.paused) {
      /* 已播完的再点一下，从头开始 */
      if (ni_D > 0 && ni_At >= ni_D - 0.5) ni_At = 0;
      ni_PlayerbarData.progress = ni_At;
      ni_PlayerbarData.paused = false;
      ni_Persist({ currentTime: ni_At, paused: false });
      ni_StartTimer();
    } else {
      ni_PlayerbarData.progress = ni_At;
      ni_PlayerbarData.paused = true;
      ni_Persist({ currentTime: ni_At, paused: true });
      ni_StopTimer();
    }

    ni_Paint();
  }

  function ni_Render() {
    if (!ni_PlayerbarData || !ni_PlayerbarData.episodeId) {
      if (ni_PlayerbarWaveFrame) {
        cancelAnimationFrame(ni_PlayerbarWaveFrame);
        ni_PlayerbarWaveFrame = 0;
      }
      ni_Host.innerHTML = '';
      return;
    }

    const ni_P = ni_PlayerbarData;

    ni_Host.innerHTML =
      '<div class="ni_playerbar" role="link" tabindex="0" ' +
        'aria-label="正在播放：' + ni_EscapeHtml(ni_TitleText()) + '，点击进入播放页">' +
        '<div class="ni_playerbar_cover">' +
          '<img src="' + ni_EscapeHtml(ni_P.cover) + '" alt="当前播放封面">' +
        '</div>' +
        '<div class="ni_playerbar_main">' +
          '<canvas class="ni_playerbar_wave" aria-hidden="true"></canvas>' +
          '<div class="ni_playerbar_title">' + ni_EscapeHtml(ni_TitleText()) + '</div>' +
          '<div class="ni_playerbar_time">' +
            ni_FormatPlayerTime(ni_P.progress) + '/' + ni_FormatPlayerTime(ni_P.duration) +
          '</div>' +
        '</div>' +
        '<button class="ni_playerbar_play" type="button" data-ni_paused="' +
          (ni_P.paused ? '1' : '0') + '" aria-label="' +
          (ni_P.paused ? '播放' : '暂停') + '">' +
          ni_PlayerbarRingMarkup() +
          '<span class="ni_playerbar_icon">' + ni_PlayerbarPlayIcon(ni_P.paused) + '</span>' +
        '</button>' +
        '<button class="ni_playerbar_list" type="button" aria-label="播放列表">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M4 6h9M4 12h9M4 18h9"/>' +
          '</svg>' +
        '</button>' +
      '</div>';

    ni_StartPlayerbarWave(ni_P);
    ni_Paint();
  }

  /* 播放条波形：Canvas 逐帧绘制。
   * 播放中波形流动，暂停时定格；用户开启「减少动态效果」时保持静止。
   * 每次重绘先取消上一帧，避免多个循环叠在一起。 */
  function ni_StartPlayerbarWave(ni_P) {
    const ni_Canvas = ni_Host.querySelector('.ni_playerbar_wave');
    if (!ni_Canvas || !ni_Canvas.getContext) return;

    if (ni_PlayerbarWaveFrame) {
      cancelAnimationFrame(ni_PlayerbarWaveFrame);
      ni_PlayerbarWaveFrame = 0;
    }

    const ni_Ctx = ni_Canvas.getContext('2d');
    if (!ni_Ctx) return;

    const ni_Reduce = window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ni_Dpr = Math.min(window.devicePixelRatio || 1, 2);
    const ni_BoxW = ni_Canvas.clientWidth || 200;
    const ni_BoxH = ni_Canvas.clientHeight || 26;
    ni_Canvas.width = Math.round(ni_BoxW * ni_Dpr);
    ni_Canvas.height = Math.round(ni_BoxH * ni_Dpr);
    ni_Ctx.setTransform(ni_Dpr, 0, 0, ni_Dpr, 0, 0);

    const ni_Count = Math.max(12, Math.floor(ni_BoxW / 7));
    const ni_Gap = ni_BoxW / ni_Count;
    const ni_BarW = Math.max(2, ni_Gap * 0.42);
    let ni_Phase = 0;

    function ni_DrawWave() {
      ni_Ctx.clearRect(0, 0, ni_BoxW, ni_BoxH);
      if (!ni_P.paused && !ni_Reduce) ni_Phase += 0.06;

      for (let ni_I = 0; ni_I < ni_Count; ni_I++) {
        const ni_Amp = Math.abs(
          Math.sin(ni_Phase + ni_I * 0.55) * 0.6 +
          Math.sin(ni_Phase * 0.7 + ni_I * 1.3) * 0.4
        );
        const ni_BarH = 3 + ni_Amp * (ni_BoxH - 8);
        const ni_X = ni_I * ni_Gap + (ni_Gap - ni_BarW) / 2;
        const ni_Y = ni_BoxH - ni_BarH;

        ni_Ctx.fillStyle = 'rgba(123, 180, 232, 0.55)';
        ni_Ctx.beginPath();
        if (ni_Ctx.roundRect) {
          ni_Ctx.roundRect(ni_X, ni_Y, ni_BarW, ni_BarH, ni_BarW / 2);
        } else {
          ni_Ctx.rect(ni_X, ni_Y, ni_BarW, ni_BarH);
        }
        ni_Ctx.fill();
      }

      ni_PlayerbarWaveFrame = requestAnimationFrame(ni_DrawWave);
    }

    ni_DrawWave();
  }

  /* 整条点击统一委托在容器上（不绑在按钮节点）：
   * 播放键 —— 就地播放 / 暂停；列表键、封面、标题、空白处 —— 进播放页。
   * 这样即使某次重绘换了按钮内部节点，点击也不会丢监听。 */
  ni_Host.addEventListener('click', function (ni_Ev) {
    if (ni_Ev.target.closest('.ni_playerbar_play')) {
      ni_Toggle(ni_Ev);
      return;
    }
    if (ni_Ev.target.closest('.ni_playerbar_list')) {
      ni_Go(ni_Ev);
      return;
    }
    ni_Go(ni_Ev);
  });

  ni_Host.addEventListener('keydown', function (ni_Ev) {
    if (ni_Ev.target.closest('button')) return;
    if (ni_Ev.key === 'Enter' || ni_Ev.key === ' ') {
      ni_Ev.preventDefault();
      ni_Go();
    }
  });

  function ni_Sync() {
    const ni_Next = ni_BuildPlayerbarData(ni_PlayerbarData);
    if (!ni_Next) return;

    const ni_Same = ni_PlayerbarData && ni_Next.episodeId === ni_PlayerbarData.episodeId;

    ni_PlayerbarData = ni_Next;
    /* 播放中就在本页刷新画面，暂停就停表；状态一律以 ni_playing 为准 */
    if (ni_Next.paused) ni_StopTimer();
    else ni_StartTimer();

    if (ni_Same && ni_Host.querySelector('.ni_playerbar')) {
      const ni_TitleEl = ni_Host.querySelector('.ni_playerbar_title');
      const ni_CoverEl = ni_Host.querySelector('.ni_playerbar_cover img');
      if (ni_TitleEl) ni_TitleEl.textContent = ni_TitleText();
      if (ni_CoverEl) ni_CoverEl.setAttribute('src', ni_PlayerbarData.cover || '');
      ni_Paint();
    } else {
      ni_Render();
    }
  }

  /* 首次渲染 */
  ni_PlayerbarData = ni_BuildPlayerbarData(null);
  if (ni_PlayerbarData) {
    ni_Render();
    if (!ni_PlayerbarData.paused) ni_StartTimer();
  } else {
    ni_Host.innerHTML = '';
  }

  /* 没有播放记录时给一个默认节目，信息全部来自数据库，保证图文一致 */
  if (!ni_PlayerbarData && typeof ni_FetchRecommend === 'function') {
    ni_FetchRecommend()
      .then(function (ni_Rec) {
        const ni_P = ni_Rec && ni_Rec.home && ni_Rec.home.player;
        if (!ni_P || !ni_P.episodeId || ni_PlayerbarData) return;
        ni_PlayerbarData = {
          episodeId: ni_P.episodeId,
          title: ni_P.title || '',
          podcastName: ni_P.podcastName || '',
          cover: ni_P.cover || '../images/cover-01.svg',
          progress: Number(ni_P.progress) || 0,
          duration: Number(ni_P.duration) || 0,
          paused: true
        };
        ni_Render();
      })
      .catch(function () { /* 接口不可用时保持播放条隐藏 */ });
  }

  /* 从播放页返回（含 bfcache 恢复）、切回标签页、其它标签页写入时刷新 */
  window.addEventListener('pageshow', ni_Sync);
  window.addEventListener('focus', ni_Sync);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) ni_Sync();
  });
  window.addEventListener('storage', function (ni_Ev) {
    if (ni_Ev.key === ni_KEY_PLAYING) ni_Sync();
  });
}

/* ----------------------------------------------------------------
 * 十、AI 知识库悬浮球（vv 星球）
 * 样式定义在 css/global.css 的「AI 知识库悬浮球」一节。
 * 只在浏览类页面注入；登录 / 注册 / 后台 / AI 页本身 / 播放器页不出现。
 * 支持拖动，位置记在 localStorage，下拉不会掉到 Tab 栏或播放条下面。
 * ---------------------------------------------------------------- */
const ni_KEY_AI_FAB_POS = 'ni_ai_fab_pos';
const ni_AI_FAB_SIZE = 52;
const ni_AI_FAB_PAGES = [
  'index.html',
  'category.html',
  'search.html',
  'profile.html',
  'subscriptions.html'
];

/* 球体：径向渐变 + 环绕光环，全部内联 SVG，不依赖任何图片 */
const ni_AI_FAB_SVG =
  '<svg viewBox="0 0 52 52" fill="none" aria-hidden="true">' +
    '<defs>' +
      '<radialGradient id="ni_fab_grad" cx="34%" cy="28%" r="78%">' +
        '<stop offset="0" stop-color="#a9ecff"/>' +
        '<stop offset="0.42" stop-color="#59c0ee"/>' +
        '<stop offset="1" stop-color="#2a63c8"/>' +
      '</radialGradient>' +
      '<linearGradient id="ni_fab_ring" x1="4" y1="14" x2="48" y2="38" gradientUnits="userSpaceOnUse">' +
        '<stop stop-color="#9fd8ff" stop-opacity="0.18"/>' +
        '<stop offset="0.45" stop-color="#eaf7ff" stop-opacity="0.95"/>' +
        '<stop offset="1" stop-color="#7bb4e8" stop-opacity="0.2"/>' +
      '</linearGradient>' +
    '</defs>' +
    /* 光环后半圈（在球体之后被遮住一部分） */
    '<ellipse cx="26" cy="27" rx="23.5" ry="8" transform="rotate(-22 26 27)" ' +
      'stroke="url(#ni_fab_ring)" stroke-width="2.4"/>' +
    '<circle cx="26" cy="26" r="17.4" fill="url(#ni_fab_grad)"/>' +
    /* 左上高光 */
    '<ellipse cx="19.4" cy="18.4" rx="5.2" ry="3.4" transform="rotate(-30 19.4 18.4)" ' +
      'fill="#ffffff" opacity="0.55"/>' +
    /* 星球表面的一道云带 */
    '<path d="M11.5 31.6c6.6 4.6 18.4 3.7 26.2-2.6" stroke="#ffffff" stroke-width="1.7" ' +
      'stroke-linecap="round" opacity="0.3"/>' +
    /* 光环前半圈：只画下面这一段，形成「穿过球体前方」的立体感 */
    '<path d="M6.6 34.4c6.2 3.1 16.4 2.3 25.3-2.6" stroke="url(#ni_fab_ring)" ' +
      'stroke-width="2.4" stroke-linecap="round"/>' +
  '</svg>';

/* 画布边界：宽屏预览时悬浮球不能跑到 390 画布之外 */
function ni_GetFabCanvas() {
  const ni_App = document.querySelector('.ni_app');
  if (ni_App) {
    const ni_Rect = ni_App.getBoundingClientRect();
    return { left: ni_Rect.left, right: ni_Rect.right, width: ni_Rect.width };
  }
  return { left: 0, right: window.innerWidth, width: window.innerWidth };
}

/* 把坐标限制在「画布内 + 视口内」，避免拖出可视区域 */
function ni_ClampFabPos(ni_X, ni_Y) {
  const ni_Canvas = ni_GetFabCanvas();
  const ni_MaxX = ni_Canvas.right - ni_AI_FAB_SIZE - 6;
  const ni_MinX = ni_Canvas.left + 6;
  const ni_MaxY = window.innerHeight - ni_AI_FAB_SIZE - 6;
  return {
    x: Math.min(Math.max(ni_X, ni_MinX), Math.max(ni_MinX, ni_MaxX)),
    y: Math.min(Math.max(ni_Y, 6), Math.max(6, ni_MaxY))
  };
}

/* 默认位置：右下角，避开 Tab 栏与迷你播放条 */
function ni_AiFabDefaultPos() {
  const ni_Canvas = ni_GetFabCanvas();
  const ni_Tabbar = document.querySelector('.ni_tabbar');
  const ni_Playerbar = document.querySelector('.ni_playerbar');

  let ni_Gap = 16;
  if (ni_Tabbar) ni_Gap += ni_Tabbar.offsetHeight || 50;
  if (ni_Playerbar) ni_Gap += ni_Playerbar.offsetHeight || 54;

  return ni_ClampFabPos(
    ni_Canvas.right - ni_AI_FAB_SIZE - 14,
    window.innerHeight - ni_Gap - ni_AI_FAB_SIZE
  );
}

function ni_ReadFabPos() {
  try {
    const ni_Raw = localStorage.getItem(ni_KEY_AI_FAB_POS);
    if (!ni_Raw) return null;
    const ni_Data = JSON.parse(ni_Raw);
    if (typeof ni_Data.x !== 'number' || typeof ni_Data.y !== 'number') return null;
    return ni_Data;
  } catch (ni_Err) {
    return null;
  }
}

function ni_SaveFabPos(ni_Pos) {
  try {
    localStorage.setItem(ni_KEY_AI_FAB_POS, JSON.stringify(ni_Pos));
  } catch (ni_Err) { /* 隐私模式下写不进去，忽略即可 */ }
}

function ni_InitAiFab() {
  const ni_Page = window.location.pathname.split('/').pop() || 'index.html';
  if (ni_AI_FAB_PAGES.indexOf(ni_Page) === -1) return;
  if (document.querySelector('#ni_aiFab')) return;

  const ni_Fab = document.createElement('button');
  ni_Fab.type = 'button';
  ni_Fab.id = 'ni_aiFab';
  ni_Fab.className = 'ni_ai_fab';
  ni_Fab.setAttribute('aria-label', '打开 AI 知识库问答');
  ni_Fab.setAttribute('title', '问问 vv · AI 知识库问答');
  ni_Fab.innerHTML =
    ni_AI_FAB_SVG +
    '<span class="ni_ai_fab_label">vv</span>' +
    '<span class="ni_ai_fab_dot"></span>';
  document.body.appendChild(ni_Fab);

  const ni_Saved = ni_ReadFabPos();
  let ni_Pos = ni_Saved ? ni_ClampFabPos(ni_Saved.x, ni_Saved.y) : ni_AiFabDefaultPos();
  let ni_UserMoved = Boolean(ni_Saved);

  function ni_ApplyPos() {
    ni_Fab.style.left = ni_Pos.x + 'px';
    ni_Fab.style.top = ni_Pos.y + 'px';
    ni_Fab.style.right = 'auto';
    ni_Fab.style.bottom = 'auto';
  }

  ni_ApplyPos();

  /* 播放条是异步渲染的，等它出来后再把默认位置往上挪一次 */
  if (!ni_UserMoved) {
    setTimeout(function () {
      if (ni_UserMoved) return;
      ni_Pos = ni_AiFabDefaultPos();
      ni_ApplyPos();
    }, 900);
  }

  let ni_Dragging = false;
  let ni_Moved = false;
  let ni_StartX = 0;
  let ni_StartY = 0;
  let ni_OriginX = 0;
  let ni_OriginY = 0;

  ni_Fab.addEventListener('pointerdown', function (ni_Ev) {
    if (ni_Ev.pointerType === 'mouse' && ni_Ev.button !== 0) return;
    ni_Dragging = true;
    ni_Moved = false;
    ni_StartX = ni_Ev.clientX;
    ni_StartY = ni_Ev.clientY;
    ni_OriginX = ni_Pos.x;
    ni_OriginY = ni_Pos.y;
    ni_Fab.setAttribute('data-ni_dragging', 'true');
    try { ni_Fab.setPointerCapture(ni_Ev.pointerId); } catch (ni_Err) { /* 部分浏览器不支持，忽略 */ }
  });

  ni_Fab.addEventListener('pointermove', function (ni_Ev) {
    if (!ni_Dragging) return;
    const ni_Dx = ni_Ev.clientX - ni_StartX;
    const ni_Dy = ni_Ev.clientY - ni_StartY;

    /* 位移超过 4px 才算拖动，否则仍然视为点击 */
    if (!ni_Moved && Math.abs(ni_Dx) + Math.abs(ni_Dy) > 4) ni_Moved = true;
    if (!ni_Moved) return;

    ni_UserMoved = true;
    ni_Pos = ni_ClampFabPos(ni_OriginX + ni_Dx, ni_OriginY + ni_Dy);
    ni_ApplyPos();
  });

  function ni_EndDrag() {
    if (!ni_Dragging) return;
    ni_Dragging = false;
    ni_Fab.removeAttribute('data-ni_dragging');
    if (ni_Moved) ni_SaveFabPos(ni_Pos);
  }

  ni_Fab.addEventListener('pointerup', ni_EndDrag);
  ni_Fab.addEventListener('pointercancel', ni_EndDrag);

  ni_Fab.addEventListener('click', function () {
    if (ni_Moved) {
      /* 刚拖动过，不要顺带打开页面 */
      ni_Moved = false;
      return;
    }
    window.location.href = 'ai.html';
  });

  /* 窗口尺寸变化后，把球重新收进画布；没拖动过就回到默认右下角 */
  window.addEventListener('resize', function () {
    ni_Pos = ni_UserMoved ? ni_ClampFabPos(ni_Pos.x, ni_Pos.y) : ni_AiFabDefaultPos();
    ni_ApplyPos();
  });
}

/* 前进 / 后退从浏览器缓存恢复页面时，也重新检查管理员角色。 */
window.addEventListener('pageshow', ni_EnforceAdminPage);

/* DOM 就绪后自动初始化 */
document.addEventListener('DOMContentLoaded', function () {
  if (!ni_EnforceAdminPage()) return;
  ni_InitCommon();
  ni_InitPlayerbar();
  ni_InitAiFab();
});
