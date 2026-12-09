/* ================================================================
 * index.js —— 首页逻辑
 * 项目：小宇宙 App 模仿（网页设计与开发三级项目）
 * 作者：倪紫微    学号：24002120421
 * 本次修改：2026-12-06 | 大模型：Kimi-K3.1-Pro
 * 创建时间：2026-10-12 09:40
 * 最后修改：2026-12-04 14:20（迷你播放条统一交给 common.js，首页不再单独渲染）
 *
 * 功能：
 *   1. 拉取首页聚合数据（GET /api/recommend 的 home 三段）
 *   2. 为你推荐：横向卡片（封面 + 栏目名 + 标题 + meta + 播放键）
 *   3. 编辑精选：竖排 + 引用评论气泡 + 听过 / 评论数据
 *   4. TA 们开始创作新播客：竖排三条
 *   5. 付费节目横幅关闭、页头大标题滚动收起
 * ================================================================ */

/* 复用的播放键图标 */
const ni_HOME_PLAY_SVG =
  '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9 6v12l9-6z"/></svg>';

/* ----------------------------------------------------------------
 * 一、为你推荐（三行一屏的横向分页）
 * ---------------------------------------------------------------- */
function ni_RenderRecommendCards(ni_List) {
  const ni_Box = document.querySelector('#ni_recList');
  if (!ni_Box) return;

  if (!ni_List || !ni_List.length) {
    ni_Box.innerHTML = '<div class="ni_empty">暂无推荐内容</div>';
    return;
  }

  /* 每 3 条组成一列，横向滑动切换下一组 */
  const ni_Pages = [];
  for (let ni_Index = 0; ni_Index < ni_List.length; ni_Index += 3) {
    ni_Pages.push(ni_List.slice(ni_Index, ni_Index + 3));
  }

  ni_Box.innerHTML = ni_Pages
    .map(function (ni_Page) {
      const ni_Rows = ni_Page
        .map(function (ni_Item) {
          return (
            '<a class="ni_rec_row" href="player.html?id=' + encodeURIComponent(ni_Item.id) + '">' +
              '<span class="ni_rec_cover">' +
                '<img src="' + ni_EscapeHtml(ni_Item.cover) + '" alt="' + ni_EscapeHtml(ni_Item.title) + '">' +
              '</span>' +
              '<span class="ni_rec_body">' +
                '<span class="ni_rec_pod">' + ni_EscapeHtml(ni_Item.podcastName) + '</span>' +
                '<span class="ni_rec_title">' + ni_EscapeHtml(ni_Item.title) + '</span>' +
                '<span class="ni_rec_meta">' + ni_EscapeHtml(ni_Item.meta || '') + '</span>' +
              '</span>' +
              '<span class="ni_rec_play" aria-hidden="true">' + ni_HOME_PLAY_SVG + '</span>' +
            '</a>'
          );
        })
        .join('');

      return '<div class="ni_rec_page">' + ni_Rows + '</div>';
    })
    .join('');
}

/* ----------------------------------------------------------------
 * 二、编辑精选（竖排 + 引用评论）
 * ---------------------------------------------------------------- */
function ni_RenderEditorPicks(ni_List) {
  const ni_Box = document.querySelector('#ni_pickList');
  if (!ni_Box) return;

  if (!ni_List || !ni_List.length) {
    ni_Box.innerHTML = '<div class="ni_empty">暂无精选内容</div>';
    return;
  }

  /* 参考图里「听过」左侧是三个听众头像，用本地头像占位 */
  const ni_Avatars = ['avatar-01.svg', 'avatar-02.svg', 'avatar-03.svg']
    .map(function (ni_File) {
      return '<img src="../images/' + ni_File + '" alt="">';
    })
    .join('');

  ni_Box.innerHTML = ni_List
    .map(function (ni_Item) {
      const ni_Quote = ni_Item.quote
        ? '<div class="ni_pick_quote"><span class="ni_pick_quote_text">' +
            ni_EscapeHtml(ni_Item.quote.userName + '：' + ni_Item.quote.content) +
          '</span></div>'
        : '';

      return (
        '<div class="ni_pick">' +
          '<a class="ni_pick_head" href="player.html?id=' + encodeURIComponent(ni_Item.id) + '">' +
            '<span class="ni_pick_cover">' +
              '<img src="' + ni_EscapeHtml(ni_Item.cover) + '" alt="' + ni_EscapeHtml(ni_Item.title) + '">' +
            '</span>' +
            '<span class="ni_pick_body">' +
              '<span class="ni_pick_pod">' + ni_EscapeHtml(ni_Item.podcastName) + '</span>' +
              '<span class="ni_pick_title">' + ni_EscapeHtml(ni_Item.title) + '</span>' +
            '</span>' +
            '<span class="ni_pick_play" aria-hidden="true">' + ni_HOME_PLAY_SVG + '</span>' +
          '</a>' +
          ni_Quote +
          '<div class="ni_pick_meta">' +
            '<span class="ni_pick_avatars">' + ni_Avatars + '</span>' +
            '<span>听过</span>' +
            '<span class="ni_pick_stat">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">' +
                '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/>' +
                '<rect x="2.6" y="13.4" width="4.2" height="6.6" rx="2"/>' +
                '<rect x="17.2" y="13.4" width="4.2" height="6.6" rx="2"/>' +
              '</svg>' +
              '<span>' + Number(ni_Item.listenCount || 0) + '</span>' +
              '<span class="ni_pick_dot">·</span>' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">' +
                '<path d="M20 12.4c0 3.6-3.6 6.5-8 6.5-1 0-2-.1-2.9-.4L4 20l1.3-3.4C4.5 15.4 4 14 4 12.4 4 8.8 7.6 6 12 6s8 2.8 8 6.4z"/>' +
              '</svg>' +
              '<span>' + Number(ni_Item.commentCount || 0) + '</span>' +
            '</span>' +
          '</div>' +
        '</div>'
      );
    })
    .join('');
}

/* ----------------------------------------------------------------
 * 三、TA 们开始创作新播客
 * ---------------------------------------------------------------- */
function ni_RenderNewPods(ni_List) {
  const ni_Box = document.querySelector('#ni_podList');
  if (!ni_Box) return;

  if (!ni_List || !ni_List.length) {
    ni_Box.innerHTML = '<div class="ni_empty">暂无新播客</div>';
    return;
  }

  const ni_QuoteIcon =
    '<svg viewBox="0 0 24 24" fill="currentColor">' +
      '<path d="M9.6 6.2C6.6 7.7 5 10.1 5 13.2V19h5.8v-6.4H8.4c0-2 .9-3.4 2.8-4.2L9.6 6.2zm8.4 0c-3 1.5-4.6 3.9-4.6 7V19h5.8v-6.4h-2.4c0-2 .9-3.4 2.8-4.2L18 6.2z"/>' +
    '</svg>';

  ni_Box.innerHTML = ni_List
    .map(function (ni_Item, ni_Index) {
      /* 第三条（参考图里是视频播客）多一个小视频图标 */
      const ni_Video = ni_Index === 2
        ? '<span class="ni_np_video" aria-hidden="true">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">' +
              '<rect x="2.6" y="5.2" width="18.8" height="13.6" rx="2"/>' +
              '<path d="M10 9.4l5 2.6-5 2.6z" fill="currentColor" stroke="none"/>' +
            '</svg>' +
          '</span>'
        : '';

      /* 新播客卡：点封面 / 名字直接进播放器，播放该栏目最新一期 */
      const ni_NpHref = ni_Item.episodeId
        ? 'player.html?id=' + encodeURIComponent(ni_Item.episodeId)
        : '#';
      const ni_NpAttrs = ' data-ni_open-pod="' + ni_EscapeHtml(ni_Item.podcastId) + '"' +
        (ni_Item.episodeId ? ' data-ni_open-ep="' + ni_EscapeHtml(ni_Item.episodeId) + '"' : '');

      return (
        '<a class="ni_np" href="' + ni_NpHref + '"' + ni_NpAttrs + '>' +
          '<span class="ni_np_cover">' +
            '<img src="' + ni_EscapeHtml(ni_Item.cover) + '" alt="' + ni_EscapeHtml(ni_Item.name) + '">' +
          '</span>' +
          '<span class="ni_np_body">' +
            '<span class="ni_np_pod">' + ni_EscapeHtml(ni_Item.name) + '</span>' +
            '<span class="ni_np_title">' + ni_EscapeHtml(ni_Item.title) + '</span>' +
            '<span class="ni_np_meta">' + ni_QuoteIcon +
              '<span>' + ni_EscapeHtml(ni_Item.meta || (ni_Item.duration
                ? Math.max(1, Math.round(ni_Item.duration / 60)) + ' 分钟'
                : '刚刚发布')) + '</span>' +
            '</span>' +
          '</span>' +
          ni_Video +
          '<span class="ni_np_play" aria-hidden="true">' + ni_HOME_PLAY_SVG + '</span>' +
        '</a>'
      );
    })
    .join('');
}

/* ----------------------------------------------------------------
 * 四、付费节目卡关闭
 * ---------------------------------------------------------------- */
function ni_InitPaidClose() {
  const ni_Paid = document.querySelector('.ni_paid');
  if (!ni_Paid) return;

  const ni_Key = 'ni_home_paid_closed';

  try {
    if (sessionStorage.getItem(ni_Key) === '1') {
      ni_Paid.remove();
      return;
    }
  } catch (ni_Err) {
    /* 隐私模式下 sessionStorage 不可用，忽略即可 */
  }

  const ni_Close = ni_Paid.querySelector('.ni_paid_close');
  if (!ni_Close) return;

  ni_Close.addEventListener('click', function (ni_Event) {
    ni_Event.preventDefault();
    ni_Event.stopPropagation();
    ni_Paid.remove();
    try {
      sessionStorage.setItem(ni_Key, '1');
    } catch (ni_Err) {
      /* 忽略存储异常 */
    }
  });
}

/* ----------------------------------------------------------------
 * 六、页头大标题滚动收起
 * ---------------------------------------------------------------- */
function ni_InitHeaderCollapse() {
  const ni_Nav = document.querySelector('#ni_nav');
  if (!ni_Nav) return;

  function ni_Sync() {
    const ni_ScrollTop = window.pageYOffset || document.documentElement.scrollTop || 0;
    ni_Nav.classList.toggle('ni_nav_collapsed', ni_ScrollTop > 40);
  }

  window.addEventListener('scroll', ni_Sync, { passive: true });
  ni_Sync();
}

/* ----------------------------------------------------------------
 * 七、数据加载
 * ---------------------------------------------------------------- */
async function ni_LoadHomeData() {
  const ni_RecList = document.querySelector('#ni_recList');
  const ni_PickList = document.querySelector('#ni_pickList');
  const ni_PodList = document.querySelector('#ni_podList');

  try {
    const ni_Data = await ni_FetchRecommend();
    const ni_Home = ni_Data.home || {};

    ni_RenderRecommendCards(ni_Home.recommend || []);
    ni_RenderEditorPicks(ni_Home.editorPicks || []);
    ni_RenderNewPods(ni_Home.newPods || []);
    /* 迷你播放条由 common.js 统一注入（#ni_playerBar），这里不再单独渲染 */
  } catch (ni_Error) {
    console.error('[niLoadHomeData] 加载失败：', ni_Error);

    if (ni_RecList) ni_RecList.innerHTML = '<div class="ni_empty">推荐数据加载失败，请确认已启动后端服务</div>';
    if (ni_PickList) ni_PickList.innerHTML = '<div class="ni_empty">精选数据加载失败</div>';
    if (ni_PodList) ni_PodList.innerHTML = '<div class="ni_empty">播客数据加载失败</div>';
  }
}

/* ----------------------------------------------------------------
 * 八、页面初始化
 * ---------------------------------------------------------------- */
document.addEventListener('DOMContentLoaded', function () {
  ni_InitHeaderCollapse();
  ni_InitPaidClose();
  ni_LoadHomeData();
});
