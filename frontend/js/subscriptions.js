/* ================================================================
 * subscriptions.js —— 订阅页（更新页）空态逻辑
 * 项目：小宇宙 App 模仿（网页设计与开发三级项目）
 * 作者：倪紫微    学号：24002120421
 * 本次修改：2026-12-09 | 大模型：Kimi-K3.1-Pro
 * 创建时间：2026-10-12 14:00
 * 最后修改：2026-12-03 17:05（空态卡插画改为球体 + 心形贴纸，贴合参考截图）
 *
 * 本页当前固定展示"空态"：头部 + 头像 + 发动态 + 空态卡。
 * 若未来有真实订阅数据，niRenderSubList 可扩展渲染订阅流。
 * ================================================================ */

const ni_SubState = {
  subList: []   // 空态：永远为空数组
};

/* ----------------------------------------------------------------
 * 一、渲染空态卡
 * ---------------------------------------------------------------- */
function ni_RenderSubList() {
  const ni_Wrap = document.querySelector('#ni_subList');
  if (!ni_Wrap) return;

  /* 游客只能看到登录引导，不展示或修改任何用户订阅状态。 */
  if (!ni_IsLoggedIn()) {
    ni_Wrap.innerHTML =
      '<div class="ni_sub_empty">' +
        '<div class="ni_sub_empty_text">' +
          '<h2 class="ni_sub_empty_title">登录后查看我的订阅</h2>' +
          '<p class="ni_sub_empty_desc">登录或注册成功后，才能查看和管理你的专属订阅内容</p>' +
        '</div>' +
        '<button class="ni_sub_import_btn" id="ni_subLoginBtn" type="button">登录 / 注册</button>' +
      '</div>';
    document.querySelector('#ni_subLoginBtn').addEventListener('click', function () {
      /* 此入口直接进入登录页，不再弹出登录引导弹窗 */
      window.location.href = 'login.html?redirect=' + encodeURIComponent(ni_GetAuthRedirect());
    });
    return;
  }

  /* 插画：球体细线轮廓 + 浅蓝心形贴纸（白色虚线描边），右上角一个翻页折角 */
  const ni_ArtSvg =
    '<svg viewBox="0 0 150 150" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      /* 球体轮廓 */
      '<circle cx="75" cy="78" r="67" stroke="#e2f1f8" stroke-width="1.3"/>' +
      /* 右上翻页折角 */
      '<path d="M100 44 L 118 26" stroke="#e2f1f8" stroke-width="1.3" stroke-linecap="round"/>' +
      '<path d="M118 26 L 118 46 L 100 46" stroke="#e2f1f8" stroke-width="1.3" stroke-linejoin="round"/>' +
      /* 心形贴纸（约球体直径的 62%，重心偏左下，底部贴近球底） */
      '<path d="M66 138 C 33 115 21 86 45 74 C 58 67 64 77 66 87 C 68 77 74 67 87 74 C 111 86 99 115 66 138 Z" ' +
        'fill="#cde8f4" stroke="#ffffff" stroke-width="4" stroke-dasharray="6 5" stroke-linejoin="round"/>' +
    '</svg>';

  ni_Wrap.innerHTML =
    '<div class="ni_sub_empty">' +
      '<div class="ni_sub_empty_text">' +
        '<h2 class="ni_sub_empty_title">在找新节目?</h2>' +
        '<p class="ni_sub_empty_desc">你还没有订阅任何节目，你可以导入外部的订阅列表</p>' +
      '</div>' +
      '<div class="ni_sub_empty_art">' + ni_ArtSvg + '</div>' +
      '<button class="ni_sub_import_btn" id="ni_subImportBtn" type="button">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
          '<path d="M12 4v9"/>' +
          '<path d="M8.4 9.8 L12 13.4 L15.6 9.8"/>' +
          '<path d="M4.5 15.5v2.6a1.4 1.4 0 0 0 1.4 1.4h12.2a1.4 1.4 0 0 0 1.4-1.4v-2.6"/>' +
        '</svg>' +
        '<span>列表导入</span>' +
      '</button>' +
    '</div>';

  const ni_ImportBtn = document.querySelector('#ni_subImportBtn');
  if (ni_ImportBtn) {
    ni_ImportBtn.addEventListener('click', function () {
      ni_ShowToast('去发现页订阅喜欢的播客吧');
      setTimeout(function () { window.location.href = 'index.html'; }, 800);
    });
  }
}

/* ----------------------------------------------------------------
 * 二、入口绑定
 * ---------------------------------------------------------------- */
function ni_InitSubEntries() {
  const ni_AvatarBtn = document.querySelector('#ni_subAvatarBtn');
  const ni_MineBtn = document.querySelector('#ni_subMineBtn');

  if (ni_AvatarBtn) {
    ni_AvatarBtn.addEventListener('click', function () {
      if (!ni_RequireLogin('发布动态')) return;
      ni_ShowToast('发动态功能演示中');
      setTimeout(function () { window.location.href = 'profile.html'; }, 800);
    });
  }

  if (ni_MineBtn) {
    ni_MineBtn.addEventListener('click', function () {
      window.location.href = 'index.html';
    });
  }
}

/* ----------------------------------------------------------------
 * 三、初始化
 * ---------------------------------------------------------------- */
document.addEventListener('DOMContentLoaded', function () {
  ni_RenderSubList();
  ni_InitSubEntries();
});
