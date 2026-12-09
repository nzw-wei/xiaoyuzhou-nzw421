/* ================================================================
 * profile.js —— 个人中心页逻辑
 * 项目：小宇宙 App 模仿（网页设计与开发三级项目）
 * 作者：倪紫微    学号：24002120421
 * 本次修改：2026-12-09 | 大模型：Kimi-K3.1-Pro
 * 创建时间：2026-10-12 15:00
 * 最后修改：2026-12-04 16:05（新增退出登录：系统区一行 + 点昵称弹出菜单）
 *
 * 功能：
 *   1. 用户信息（已登录走 GET /api/user/profile，未登录展示未登录态）
 *   2. 个人页顶部快捷入口与 PLUS 卡交互
 *   3. 播放设置：倍速、自动续播、仅 Wi-Fi 下载、深色模式
 *   4. 设置项持久化到 localStorage
 *   5. 退出登录：点昵称弹出账号菜单，或点系统区「退出登录」
 * ================================================================ */

/* 设置项本地存储键 */
const ni_PROFILE_KEY = 'ni_profile_settings';

/* 可用播放倍速 */
const ni_PlayRateList = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0];

/* 页面状态 */
const ni_ProfileState = {
  user: null,
  settings: {
    autoPlay: true,
    downloadWifiOnly: true,
    notifyNewEpisode: false,
    darkMode: false
  },
  playRate: 1.0
};

/* ----------------------------------------------------------------
 * 一、设置读写
 * ---------------------------------------------------------------- */
function ni_ReadProfileSettings() {
  try {
    const ni_Raw = localStorage.getItem(ni_PROFILE_KEY);
    if (ni_Raw) {
      const ni_Parsed = JSON.parse(ni_Raw);
      ni_ProfileState.settings = Object.assign({}, ni_ProfileState.settings, ni_Parsed.settings || {});
      if (ni_Parsed.playRate) ni_ProfileState.playRate = ni_Parsed.playRate;
    }
  } catch (ni_e) {
    /* 解析失败则使用默认值 */
  }
}

function ni_WriteProfileSettings() {
  try {
    localStorage.setItem(ni_PROFILE_KEY, JSON.stringify({
      settings: ni_ProfileState.settings,
      playRate: ni_ProfileState.playRate
    }));
  } catch (ni_e) {
    /* 忽略写入异常 */
  }
}

/* ----------------------------------------------------------------
 * 二、用户信息头部
 * ---------------------------------------------------------------- */
function ni_RenderProfileHead(ni_User) {
  const ni_NameLink = document.querySelector('#ni_meName');
  const ni_NameText = document.querySelector('#ni_meName .ni_me_name_text');
  const ni_AvatarLink = document.querySelector('#ni_meAvatar');
  const ni_Sub = document.querySelector('#ni_meSub');
  const ni_LogoutRow = document.querySelector('#ni_logoutRow');
  const ni_PopName = document.querySelector('#ni_mePopName');
  const ni_PopId = document.querySelector('#ni_mePopId');
  if (!ni_NameLink || !ni_NameText || !ni_AvatarLink) return;

  const ni_AvatarImg = ni_AvatarLink.querySelector('img');

  if (!ni_User) {
    /* 未登录：昵称位显示「未登录」，头像用灰色占位图，点击进入登录页 */
    ni_NameText.textContent = '未登录';
    ni_NameLink.setAttribute('href', 'login.html?redirect=profile.html');
    ni_AvatarLink.setAttribute('href', 'login.html?redirect=profile.html');
    if (ni_AvatarImg) {
      ni_AvatarImg.setAttribute('src', '../images/avatar-guest.svg');
      ni_AvatarImg.setAttribute('alt', '未登录头像');
    }
    if (ni_Sub) {
      ni_Sub.hidden = true;
      ni_Sub.textContent = '';
    }
    /* 未登录不显示「退出登录」，也不弹出账号菜单 */
    if (ni_LogoutRow) ni_LogoutRow.hidden = true;
    ni_SetLogoutPop(false);
    return;
  }

  ni_NameText.textContent = ni_User.nickname || ni_User.userId || '我';
  ni_NameLink.setAttribute('href', 'profile.html');
  ni_AvatarLink.setAttribute('href', 'profile.html');
  if (ni_AvatarImg) {
    ni_AvatarImg.setAttribute('src', ni_User.avatar || '../images/avatar-guest.svg');
    ni_AvatarImg.setAttribute('alt', ni_User.nickname || '我的头像');
  }
  if (ni_Sub) {
    const ni_Joined = String(ni_User.joinedTime || '').slice(0, 10);
    ni_Sub.hidden = false;
    ni_Sub.textContent = '账号：' + (ni_User.userId || '') + (ni_Joined ? ' · 注册于 ' + ni_Joined : '');
  }

  /* 已登录：系统区出现「退出登录」，昵称菜单里也带上账号信息 */
  if (ni_LogoutRow) ni_LogoutRow.hidden = false;
  if (ni_PopName) ni_PopName.textContent = ni_User.nickname || ni_User.userId || '我';
  if (ni_PopId) ni_PopId.textContent = '账号：' + (ni_User.userId || '—');
}

/* ----------------------------------------------------------------
 * 三、开关组件（鼠标 + 键盘）
 * ---------------------------------------------------------------- */
function ni_InitSwitch() {
  const ni_Switches = document.querySelectorAll('.ni_switch');
  if (!ni_Switches.length) return;

  ni_Switches.forEach(function (ni_Switch) {
    ni_Switch.setAttribute('tabindex', '0');
    ni_Switch.setAttribute('role', 'switch');

    function ni_ToggleSwitch() {
      if (!ni_RequireLogin('修改个人播放设置')) return;
      const ni_Key = ni_Switch.getAttribute('data-ni_setting');
      const ni_On = ni_Switch.classList.toggle('ni_switch_on');
      ni_Switch.setAttribute('aria-checked', ni_On ? 'true' : 'false');

      if (ni_Key) {
        ni_ProfileState.settings[ni_Key] = ni_On;
        ni_WriteProfileSettings();
      }

      /* 深色模式开关联动全站主题 */
      if (ni_Key === 'darkMode') {
        const ni_Target = ni_On ? 'dark' : 'light';
        if (ni_GetTheme() !== ni_Target) ni_ToggleTheme();
      } else {
        ni_ShowToast(ni_On ? '已开启' : '已关闭');
      }
    }

    ni_Switch.addEventListener('click', ni_ToggleSwitch);
    ni_Switch.addEventListener('keydown', function (ni_Event) {
      if (ni_Event.key === 'Enter' || ni_Event.key === ' ') {
        ni_Event.preventDefault();
        ni_ToggleSwitch();
      }
    });
  });
}

/* 从本地设置回填开关初始状态 */
function ni_InitSettingSwitches() {
  document.querySelectorAll('.ni_switch[data-ni_setting]').forEach(function (ni_Switch) {
    const ni_Key = ni_Switch.getAttribute('data-ni_setting');
    let ni_Value = !!ni_ProfileState.settings[ni_Key];

    /* 深色模式开关跟随实际主题 */
    if (ni_Key === 'darkMode') ni_Value = ni_GetTheme() === 'dark';

    ni_Switch.classList.toggle('ni_switch_on', ni_Value);
    ni_Switch.setAttribute('aria-checked', ni_Value ? 'true' : 'false');
  });
}

/* ----------------------------------------------------------------
 * 五、播放倍速
 * ---------------------------------------------------------------- */
function ni_RateLabel(ni_Rate) {
  return ni_Rate.toFixed(ni_Rate === 1 ? 1 : (String(ni_Rate).split('.')[1] || '').length) + 'x';
}

function ni_InitPlayRate() {
  const ni_Panel = document.querySelector('#ni_ratePanel');
  const ni_Value = document.querySelector('#ni_rateValue');
  if (!ni_Panel) return;

  ni_Panel.innerHTML = ni_PlayRateList
    .map(function (ni_Rate) {
      const ni_Active = ni_Rate === ni_ProfileState.playRate ? ' ni_rate_item_active' : '';
      return '<span class="ni_rate_item' + ni_Active + '" data-ni_rate="' + ni_Rate + '">' +
        ni_RateLabel(ni_Rate) + '</span>';
    })
    .join('');

  if (ni_Value) ni_Value.textContent = ni_RateLabel(ni_ProfileState.playRate);

  ni_Panel.addEventListener('click', function (ni_Event) {
    const ni_Item = ni_Event.target.closest('.ni_rate_item');
    if (!ni_Item || !ni_RequireLogin('修改个人播放设置')) return;

    const ni_Rate = Number(ni_Item.getAttribute('data-ni_rate'));
    ni_ProfileState.playRate = ni_Rate;
    ni_WriteProfileSettings();

    ni_Panel.querySelectorAll('.ni_rate_item').forEach(function (ni_I) {
      ni_I.classList.toggle('ni_rate_item_active', ni_I === ni_Item);
    });

    if (ni_Value) ni_Value.textContent = ni_RateLabel(ni_Rate);
    ni_ShowToast('播放倍速已设为 ' + ni_RateLabel(ni_Rate));
  });
}

/* ----------------------------------------------------------------
 * 六、功能入口
 * ---------------------------------------------------------------- */
function ni_InitEntries() {
  const ni_Map = {
    subscriptions: 'subscriptions.html',
    admin: 'admin.html',
    login: 'login.html?redirect=profile.html'
  };

  document.querySelectorAll('[data-ni_entry]').forEach(function (ni_Entry) {
    ni_Entry.addEventListener('click', function (ni_Event) {
      const ni_Target = ni_Entry.getAttribute('data-ni_entry');

      if (ni_Target !== 'login' && !ni_IsLoggedIn()) {
        ni_Event.preventDefault();
        ni_RequireLogin(ni_Target === 'admin' ? '访问内容管理后台' : '查看我的订阅');
        return;
      }

      /* 后台只有管理员能进：普通用户点击时只给一句提示，
       * 不跳 login.html，避免「后台 → 登录 → 后台」来回打转。 */
      if (ni_Target === 'admin' && ni_IsLoggedIn()) {
        const ni_CurUser = ni_GetUser();
        if (!ni_CurUser || ni_CurUser.role !== 'admin') {
          ni_Event.preventDefault();
          ni_ShowToast('当前账号不是管理员，无法访问后台');
          return;
        }
      }

      if (ni_Map[ni_Target]) window.location.href = ni_Map[ni_Target];
    });
  });
}

/* ----------------------------------------------------------------
 * 六、个人页顶部快捷入口（对齐参考图）
 * ----------------------------------------------------------------
 * 未登录时各入口的 href 已指向登录页，这里直接放行；
 * 已登录时拦截默认跳转，按入口给出对应反馈。
 * ---------------------------------------------------------------- */
function ni_InitMeTop() {
  const ni_Logged = ni_IsLoggedIn();

  /* 快捷入口列表 */
  document.querySelectorAll('.ni_me_item[data-ni_me]').forEach(function (ni_Item) {
    ni_Item.addEventListener('click', function (ni_Event) {
      if (!ni_Logged) {
        ni_Event.preventDefault();
        ni_RequireLogin('使用个人中心功能');
        return;
      }

      ni_Event.preventDefault();
      const ni_Key = ni_Item.getAttribute('data-ni_me');

      if (ni_Key === 'history') {
        const ni_Playing = ni_GetPlaying();
        if (ni_Playing && ni_Playing.episodeId) {
          window.location.href = 'player.html?id=' + encodeURIComponent(ni_Playing.episodeId);
        } else {
          ni_ShowToast('还没有收听记录，先去发现页听听吧');
        }
        return;
      }

      const ni_Tips = {
        home: '个人主页正在建设中，先看看「我的订阅」吧',
        create: '创作中心暂未开放，可先在后台「单集管理」里维护内容',
        notice: '暂无更多新通知',
        download: '当前没有下载中的节目',
        favorite: '收藏夹功能在后台「单集管理」中维护'
      };
      ni_ShowToast(ni_Tips[ni_Key] || '功能正在建设中');
    });
  });

  /* PLUS 卡：游客先登录，登录用户再进入会员功能。 */
  const ni_Plus = document.querySelector('.ni_me_plus');
  if (ni_Plus) {
    ni_Plus.addEventListener('click', function (ni_Event) {
      ni_Event.preventDefault();
      if (!ni_Logged) {
        ni_RequireLogin('开通小宇宙 PLUS');
        return;
      }
      ni_ShowToast('小宇宙 PLUS 会员暂未开放购买');
    });
  }

  /* 已登录：头像不再是登录入口，点击给出资料编辑提示（昵称改为弹出账号菜单） */
  if (ni_Logged) {
    ['#ni_meAvatar'].forEach(function (ni_Sel) {
      const ni_El = document.querySelector(ni_Sel);
      if (!ni_El) return;
      ni_El.addEventListener('click', function (ni_Event) {
        ni_Event.preventDefault();
        ni_ShowToast('资料编辑暂未开放，可在后台「用户管理」中修改');
      });
    });
  }

  /* 贴纸胶囊 */
  const ni_Sticker = document.querySelector('#ni_meSticker');
  if (ni_Sticker) {
    ni_Sticker.addEventListener('click', function () {
      if (!ni_RequireLogin('使用个人贴纸')) return;
      ni_ShowToast('贴纸功能正在内测中');
    });
  }
}

/* ----------------------------------------------------------------
 * 七、退出登录（昵称弹层 + 系统区一行）
 * ----------------------------------------------------------------
 * 按钮本身挂 data-ni_action="logout"，由 common.js 的全局委托
 * 统一清理 token 与用户缓存、提示并跳回首页；这里只负责
 * 弹层的开合与键盘可达性。
 * ---------------------------------------------------------------- */
function ni_SetLogoutPop(ni_Open) {
  const ni_Pop = document.querySelector('#ni_mePop');
  const ni_Name = document.querySelector('#ni_meName');
  if (!ni_Pop) return;

  ni_Pop.hidden = !ni_Open;
  if (ni_Name) ni_Name.setAttribute('aria-expanded', ni_Open ? 'true' : 'false');
}

function ni_InitLogoutPop() {
  const ni_Name = document.querySelector('#ni_meName');
  const ni_Pop = document.querySelector('#ni_mePop');

  if (ni_Name && ni_Pop) {
    /* 点昵称：已登录弹账号菜单；未登录保持原样，直接去登录页 */
    ni_Name.addEventListener('click', function (ni_Event) {
      if (!ni_IsLoggedIn()) return;
      ni_Event.preventDefault();
      ni_SetLogoutPop(ni_Pop.hidden);
    });

    /* 点菜单与昵称以外的位置收起 */
    document.addEventListener('click', function (ni_Event) {
      if (ni_Pop.hidden) return;
      if (ni_Event.target.closest('#ni_mePop') || ni_Event.target.closest('#ni_meName')) return;
      ni_SetLogoutPop(false);
    });

    document.addEventListener('keydown', function (ni_Event) {
      if (ni_Event.key === 'Escape' && !ni_Pop.hidden) ni_SetLogoutPop(false);
    });
  }

  /* 系统区那一行支持键盘触发（Enter / 空格），与鼠标点击等价 */
  const ni_Row = document.querySelector('#ni_logoutRow');
  if (ni_Row) {
    ni_Row.addEventListener('keydown', function (ni_Event) {
      if (ni_Event.key === 'Enter' || ni_Event.key === ' ') {
        ni_Event.preventDefault();
        ni_Row.click();
      }
    });
  }
}

/* ----------------------------------------------------------------
 * 八、数据加载
 * ---------------------------------------------------------------- */
async function ni_LoadProfileData() {
  /* 未登录不请求接口（避免 401 强制跳转），直接用缓存里的用户信息 */
  if (!ni_IsLoggedIn()) {
    ni_RenderProfileHead(null);
    return;
  }

  try {
    const ni_User = await ni_FetchUser();
    ni_ProfileState.user = ni_User;
    /* 同步顶栏显示的最新资料 */
    ni_SaveAuth(ni_GetToken(), ni_User);
    ni_RenderProfileHead(ni_User);

    /* 订阅数以后端为准，写入本地缓存供其他页面判断「已订阅」 */
    try {
      const ni_Subs = await ni_FetchMySubscriptions();
      const ni_List = Array.isArray(ni_Subs) ? ni_Subs : (ni_Subs.list || []);
      ni_SetSubCache(ni_List.map(function (ni_Item) {
        const ni_Pod = ni_Item.podcast || ni_Item;
        return ni_Pod.id;
      }).filter(Boolean));
    } catch (ni_e) {
      /* 订阅拉取失败不影响主信息展示 */
    }
  } catch (ni_Error) {
    console.error('[niLoadProfileData] 加载失败：', ni_Error);
    const ni_Cached = ni_GetUser();
    ni_RenderProfileHead(ni_Cached);
    ni_ShowToast('用户信息加载失败，已显示本地缓存');
  }
}

/* ----------------------------------------------------------------
 * 八、页面初始化
 * ---------------------------------------------------------------- */
document.addEventListener('DOMContentLoaded', function () {
  ni_ReadProfileSettings();
  ni_InitSettingSwitches();
  ni_InitSwitch();
  ni_InitPlayRate();
  ni_InitEntries();
  ni_InitMeTop();
  ni_InitLogoutPop();
  ni_LoadProfileData();
});
