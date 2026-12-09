/* ================================================================
 * category.js —— 推荐（栏目）页逻辑
 * 项目：小宇宙 App 模仿（网页设计与开发三级项目）
 * 作者：倪紫微    学号：24002120421
 * 本次修改：2026-12-09 | 大模型：Kimi-K3.1-Pro
 * 创建时间：2026-10-12 10:20
 * 最后修改：2026-12-04 17:10（去掉栏目详情模式，点节目一律进播放器）
 *
 * 本页只有一种形态：推荐列表
 *   —— 顶部横向分类、全部/近期热门、只看未订阅、播客条目。
 * 点任意节目不再进「栏目详情页」，而是直接播放该栏目最新一集
 * （链接带 data-ni_open-ep 直接跳；缺单集 id 时由 common.js 的
 *  niOpenPodcast() 查接口兜底）。
 * ================================================================ */

/* ----------------------------------------------------------------
 * 零、推荐模式：状态与图标
 * ---------------------------------------------------------------- */
const ni_RecState = {
  podcasts: [],
  categories: [],
  epMap: {},            /* podcastId -> 最新单集 { id, title, cover, publishTime, duration } */
  activeCategory: '',   /* 当前分类 id，空串表示全部分类 */
  showCount: 3,         /* 分类条同时展示的卡片数，其余收进下拉面板 */
  filter: 'all',        /* all 按更新时间 / hot 按热度 */
  unsubOnly: false
};

/* 分类图标（线性描边，随文字一起变色） */
const ni_REC_ICONS = {
  tech:
    '<rect x="7" y="7" width="10" height="10" rx="2"/>' +
    '<path d="M10.5 3.5v3.5M13.5 3.5v3.5M10.5 17v3.5M13.5 17v3.5M3.5 10.5H7M3.5 13.5H7M17 10.5h3.5M17 13.5h3.5"/>',
  business:
    '<path d="M4 20h16"/>' +
    '<rect x="5.5" y="12.5" width="3" height="5.5" rx="1"/>' +
    '<rect x="10.5" y="8.5" width="3" height="9.5" rx="1"/>' +
    '<rect x="15.5" y="5" width="3" height="13" rx="1"/>',
  culture:
    '<path d="M12 6.6C10.4 5.4 8.3 4.8 6 4.8v12.8c2.3 0 4.4.6 6 1.8 1.6-1.2 3.7-1.8 6-1.8V4.8c-2.3 0-4.4.6-6 1.8z"/>' +
    '<path d="M12 6.6v12.8"/>',
  life:
    '<path d="M4.8 8h11.4v6.2a4.2 4.2 0 0 1-4.2 4.2H9a4.2 4.2 0 0 1-4.2-4.2V8z"/>' +
    '<path d="M16.2 9.6h1.7a2.3 2.3 0 0 1 0 4.6h-1.7"/>' +
    '<path d="M7.6 4.4c.6.7.6 1.4 0 2.1M11.2 4.4c.6.7.6 1.4 0 2.1"/>',
  design:
    '<path d="M14.4 4.4l5.2 5.2-8.3 8.3a3.2 3.2 0 0 1-2.2.9H4.4v-4.7a3.2 3.2 0 0 1 .9-2.2z"/>' +
    '<path d="M12.8 6l5.2 5.2"/>',
  default:
    '<circle cx="12" cy="12" r="8"/>' +
    '<path d="M12 8.4v7.2M8.4 12h7.2"/>'
};

function ni_RecIcon(ni_Id) {
  const ni_Path = ni_REC_ICONS[ni_Id] || ni_REC_ICONS.default;
  return '<svg class="ni_rec_tab_icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">' + ni_Path + '</svg>';
}

/* ----------------------------------------------------------------
 * 一、推荐模式：分类 Tab
 * ---------------------------------------------------------------- */
function ni_RenderRecTabs() {
  const ni_Box = document.querySelector('#ni_recTabs');
  if (!ni_Box) return;

  if (!ni_RecState.categories.length) {
    ni_Box.innerHTML = '<div class="ni_rec_tabs_loading">暂无分类</div>';
    return;
  }

  /* 按截图：分类条只露出三张卡并整体靠右，其余分类点箭头从下拉面板里选。
     窗口从当前分类开始取；靠近末尾时向前回退，保证始终凑满三张。 */
  const ni_All = ni_RecState.categories;
  const ni_Span = Math.min(ni_RecState.showCount, ni_All.length);
  let ni_Index = ni_All.findIndex(function (ni_Cat) {
    return ni_Cat.id === ni_RecState.activeCategory;
  });
  if (ni_Index < 0) ni_Index = 0;
  const ni_Start = Math.max(0, Math.min(ni_Index, ni_All.length - ni_Span));

  ni_Box.innerHTML = ni_All
    .slice(ni_Start, ni_Start + ni_Span)
    .map(function (ni_Cat) {
      const ni_Active = ni_Cat.id === ni_RecState.activeCategory ? ' ni_rec_tab_active' : '';
      /* 参考图结构：分类名在上，圆角图标框在下 */
      return '<button class="ni_rec_tab' + ni_Active + '" type="button" data-ni_rec-cat="' +
        ni_EscapeHtml(ni_Cat.id) + '">' +
        '<span class="ni_rec_tab_name">' + ni_EscapeHtml(ni_Cat.name) + '</span>' +
        '<span class="ni_rec_tab_box">' + ni_RecIcon(ni_Cat.id) + '</span>' +
        '</button>';
    })
    .join('');

  ni_RenderRecPanel();
}

/* 下拉面板：列出全部分类 */
function ni_RenderRecPanel() {
  const ni_Grid = document.querySelector('#ni_recPanelGrid');
  if (!ni_Grid) return;

  ni_Grid.innerHTML = ni_RecState.categories
    .map(function (ni_Cat) {
      const ni_Active = ni_Cat.id === ni_RecState.activeCategory ? ' ni_rec_panel_item_active' : '';
      return '<button class="ni_rec_panel_item' + ni_Active + '" type="button" data-ni_rec-cat="' +
        ni_EscapeHtml(ni_Cat.id) + '">' +
        ni_RecIcon(ni_Cat.id) +
        '<span>' + ni_EscapeHtml(ni_Cat.name) + '</span>' +
        '</button>';
    })
    .join('');
}

/* 开合下拉面板，同时同步箭头状态 */
function ni_SetRecPanel(ni_Open) {
  const ni_Panel = document.querySelector('#ni_recPanel');
  const ni_Expand = document.querySelector('#ni_recExpand');
  if (!ni_Panel || !ni_Expand) return;

  ni_Panel.hidden = !ni_Open;
  ni_Expand.classList.toggle('ni_rec_expand_open', ni_Open);
  ni_Expand.setAttribute('aria-expanded', ni_Open ? 'true' : 'false');
}

/* ----------------------------------------------------------------
 * 二、推荐模式：列表渲染
 * ---------------------------------------------------------------- */
function ni_RecLatestTime(ni_Pad) {
  const ni_Ep = ni_RecState.epMap[ni_Pad.id];
  return ni_Ep && ni_Ep.publishTime ? String(ni_Ep.publishTime) : '';
}

function ni_RecFilteredList() {
  return ni_RecState.podcasts
    .filter(function (ni_Pad) {
      /* 分类过滤 */
      if (ni_RecState.activeCategory) {
        const ni_Ids = ni_Pad.categoryIds || [];
        if (ni_Ids.indexOf(ni_RecState.activeCategory) === -1) return false;
      }
      /* 只看未订阅 */
      if (ni_RecState.unsubOnly && ni_IsSubscribed(ni_Pad.id)) return false;
      return true;
    })
    .sort(function (ni_A, ni_B) {
      if (ni_RecState.filter === 'hot') {
        return (ni_B.subscriberCount || 0) - (ni_A.subscriberCount || 0);
      }
      const ni_Ta = ni_RecLatestTime(ni_A);
      const ni_Tb = ni_RecLatestTime(ni_B);
      if (ni_Ta && ni_Tb && ni_Ta !== ni_Tb) return ni_Tb.localeCompare(ni_Ta);
      if (ni_Ta && !ni_Tb) return -1;
      if (!ni_Ta && ni_Tb) return 1;
      return (ni_B.subscriberCount || 0) - (ni_A.subscriberCount || 0);
    });
}

function ni_RenderRecList() {
  const ni_List = document.querySelector('#ni_recList');
  if (!ni_List) return;

  const ni_Data = ni_RecFilteredList();

  if (!ni_Data.length) {
    ni_List.innerHTML = '<div class="ni_empty">' +
      (ni_RecState.unsubOnly ? '这个分类下暂时没有未订阅的节目' : '这个分类下暂时没有节目') +
      '</div>';
    return;
  }

  ni_List.innerHTML = ni_Data
    .map(function (ni_Pad) {
      const ni_Subscribed = ni_IsSubscribed(ni_Pad.id);
      const ni_Ep = ni_RecState.epMap[ni_Pad.id];
      const ni_Quote = ni_Ep && ni_Ep.title
        ? ni_EscapeHtml(ni_Ep.title)
        : '暂无已发布单集';
      /* 有已发布单集时，这一行本身就是「播放本期」的入口 */
      const ni_PlayAttr = ni_Ep && ni_Ep.id
        ? ' data-ni_play-ep="' + ni_EscapeHtml(ni_Ep.id) + '"'
        : '';
      const ni_QuoteTag = ni_Ep && ni_Ep.id ? 'button' : 'div';

      /* 封面与栏目名：点节目直接进播放器（该栏目最新一集） */
      const ni_PodAttrs = ' data-ni_open-pod="' + ni_EscapeHtml(ni_Pad.id) + '"' +
        (ni_Ep && ni_Ep.id
          ? ' data-ni_open-ep="' + ni_EscapeHtml(ni_Ep.id) + '"'
          : '');
      const ni_PodHref = ni_Ep && ni_Ep.id
        ? 'player.html?id=' + encodeURIComponent(ni_Ep.id)
        : '#';

      return (
        '<article class="ni_rec_item" data-ni_open-pod="' + ni_EscapeHtml(ni_Pad.id) + '">' +
          '<a class="ni_rec_cover" href="' + ni_PodHref + '"' + ni_PodAttrs + '>' +
            '<img src="' + ni_EscapeHtml(ni_Pad.cover) + '" alt="' + ni_EscapeHtml(ni_Pad.name) + '">' +
          '</a>' +
          '<div class="ni_rec_body">' +
            '<div class="ni_rec_head">' +
              '<a class="ni_rec_name" href="' + ni_PodHref + '"' + ni_PodAttrs + '>' +
                ni_EscapeHtml(ni_Pad.name) +
              '</a>' +
              '<button class="ni_rec_add' + (ni_Subscribed ? ' ni_rec_add_on' : '') + '" type="button" ' +
                'data-ni_sub="' + ni_EscapeHtml(ni_Pad.id) + '" ' +
                'aria-label="' + (ni_Subscribed ? '已订阅' : '订阅') + '">' +
                (ni_Subscribed
                  ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>'
                  : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>') +
              '</button>' +
            '</div>' +
            '<div class="ni_rec_desc">' + ni_EscapeHtml(ni_Pad.description || '这位主播还没有填写简介。') + '</div>' +
            '<' + ni_QuoteTag + ' class="ni_rec_quote' + (ni_PlayAttr ? ' ni_rec_quote_play' : '') + '"' +
              (ni_PlayAttr ? ' type="button"' : '') + ni_PlayAttr +
              (ni_PlayAttr ? ' aria-label="播放本期：' + ni_Quote + '"' : '') + '>' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
                '<circle cx="12" cy="12" r="9"/><path d="M10 8.4l6 3.6-6 3.6z"/>' +
              '</svg>' +
              '<span class="ni_rec_quote_text">' + ni_Quote + '</span>' +
            '</' + ni_QuoteTag + '>' +
          '</div>' +
        '</article>'
      );
    })
    .join('');
}

/* ----------------------------------------------------------------
 * 三、推荐模式：交互
 * ---------------------------------------------------------------- */
function ni_InitRecEvents() {
  const ni_Tabs = document.querySelector('#ni_recTabs');
  if (ni_Tabs) {
    ni_Tabs.addEventListener('click', function (ni_Event) {
      const ni_Tab = ni_Event.target.closest('[data-ni_rec-cat]');
      if (!ni_Tab) return;
      ni_RecState.activeCategory = ni_Tab.getAttribute('data-ni_rec-cat');
      ni_RenderRecTabs();
      ni_RenderRecList();
    });
  }

  /* 全部 / 近期热门 */
  const ni_FilterBar = document.querySelector('#ni_recFilterBar');
  if (ni_FilterBar) {
    ni_FilterBar.addEventListener('click', function (ni_Event) {
      const ni_Chip = ni_Event.target.closest('[data-ni_rec-filter]');
      if (!ni_Chip) return;

      ni_RecState.filter = ni_Chip.getAttribute('data-ni_rec-filter');
      ni_FilterBar.querySelectorAll('.ni_rec_chip').forEach(function (ni_Item) {
        ni_Item.classList.toggle('ni_rec_chip_active', ni_Item === ni_Chip);
      });

      const ni_Tip = document.querySelector('#ni_recTip');
      if (ni_Tip) {
        ni_Tip.textContent = ni_RecState.filter === 'hot' ? '按近期热度排序' : '按节目更新时间排序';
      }

      ni_RenderRecList();
    });
  }

  /* 只看未订阅 */
  const ni_UnsubSwitch = document.querySelector('#ni_recUnsubSwitch');
  if (ni_UnsubSwitch) {
    function ni_ToggleUnsub() {
      ni_RecState.unsubOnly = !ni_RecState.unsubOnly;
      ni_UnsubSwitch.classList.toggle('ni_switch_on', ni_RecState.unsubOnly);
      ni_UnsubSwitch.setAttribute('aria-checked', ni_RecState.unsubOnly ? 'true' : 'false');
      ni_RenderRecList();
    }

    ni_UnsubSwitch.addEventListener('click', ni_ToggleUnsub);
    ni_UnsubSwitch.addEventListener('keydown', function (ni_Event) {
      if (ni_Event.key === 'Enter' || ni_Event.key === ' ') {
        ni_Event.preventDefault();
        ni_ToggleUnsub();
      }
    });
  }

  /* 展开箭头：分类横向滚动 */
  /* 箭头：开合「全部分类」面板 */
  const ni_Expand = document.querySelector('#ni_recExpand');
  if (ni_Expand) {
    ni_Expand.addEventListener('click', function (ni_Event) {
      ni_Event.stopPropagation();
      const ni_Panel = document.querySelector('#ni_recPanel');
      ni_SetRecPanel(!!ni_Panel && ni_Panel.hidden);
    });
  }

  /* 面板里选分类 */
  const ni_PanelGrid = document.querySelector('#ni_recPanelGrid');
  if (ni_PanelGrid) {
    ni_PanelGrid.addEventListener('click', function (ni_Event) {
      const ni_Item = ni_Event.target.closest('[data-ni_rec-cat]');
      if (!ni_Item) return;
      ni_RecState.activeCategory = ni_Item.getAttribute('data-ni_rec-cat');
      ni_SetRecPanel(false);
      ni_RenderRecTabs();
      ni_RenderRecList();
    });
  }

  /* 点面板外或按 Esc 收起 */
  document.addEventListener('click', function (ni_Event) {
    const ni_Panel = document.querySelector('#ni_recPanel');
    if (!ni_Panel || ni_Panel.hidden) return;
    if (ni_Event.target.closest('#ni_recPanel') || ni_Event.target.closest('#ni_recExpand')) return;
    ni_SetRecPanel(false);
  });

  document.addEventListener('keydown', function (ni_Event) {
    if (ni_Event.key === 'Escape') ni_SetRecPanel(false);
  });

  /* 列表：播放本期 / 订阅按钮 / 整卡跳详情 */
  const ni_List = document.querySelector('#ni_recList');
  if (ni_List) {
    ni_List.addEventListener('click', function (ni_Event) {
      /* 单集摘录行：直接进这一集的播放页 */
      const ni_PlayEp = ni_Event.target.closest('[data-ni_play-ep]');
      if (ni_PlayEp) {
        ni_Event.preventDefault();
        ni_Event.stopPropagation();
        window.location.href = 'player.html?id=' +
          encodeURIComponent(ni_PlayEp.getAttribute('data-ni_play-ep'));
        return;
      }

      const ni_SubBtn = ni_Event.target.closest('[data-ni_sub]');
      if (ni_SubBtn) {
        ni_Event.preventDefault();
        ni_Event.stopPropagation();
        const ni_Id = ni_SubBtn.getAttribute('data-ni_sub');
        const ni_Task = ni_ToggleSubscription(ni_Id);
        if (!ni_Task) return;
        ni_Task.then(function (ni_Subscribed) {
            ni_ShowToast(ni_Subscribed ? '已订阅该栏目' : '已取消订阅');
            ni_RenderRecList();
          })
          .catch(function () {
            ni_ShowToast('订阅操作失败，请稍后重试');
            ni_RenderRecList();
          });
        return;
      }

      /* 其余区域（封面 / 栏目名 / 整卡空白处）都带 data-ni_open-pod，
       * 由 common.js 的全局委托统一跳播放器，这里不再单独处理。 */
    });
  }
}

/* ----------------------------------------------------------------
 * 四、推荐模式：数据加载
 * ---------------------------------------------------------------- */
async function ni_LoadRecData() {
  const ni_List = document.querySelector('#ni_recList');
  try {
    const ni_Results = await Promise.all([
      ni_FetchPodcasts({ page: 1, size: 50 }),
      ni_FetchEpisodes({ page: 1, size: 100 }),
      ni_FetchCategories()
    ]);

    ni_RecState.podcasts = ni_Results[0].list || [];
    ni_RecState.categories = Array.isArray(ni_Results[2]) ? ni_Results[2] : [];

    /* 每个播客取发布时间最新的一集，作为条目里的「最新单集」摘录与播放入口 */
    const ni_Episodes = ni_Results[1].list || [];
    ni_Episodes.forEach(function (ni_Ep) {
      const ni_Pid = ni_Ep.podcastId;
      if (!ni_Pid || String(ni_Ep.status || 'pass') !== 'pass') return;
      const ni_Prev = ni_RecState.epMap[ni_Pid];
      if (!ni_Prev || String(ni_Ep.publishTime || '').localeCompare(String(ni_Prev.publishTime || '')) > 0) {
        ni_RecState.epMap[ni_Pid] = {
          id: ni_Ep.id,
          title: ni_Ep.title,
          cover: ni_Ep.cover,
          duration: ni_Ep.duration,
          publishTime: ni_Ep.publishTime
        };
      }
    });

    /* 默认选中第一个分类 */
    if (ni_RecState.categories.length) {
      ni_RecState.activeCategory = ni_RecState.categories[0].id;
    }

    ni_RenderRecTabs();
    ni_RenderRecList();
    ni_InitRecEvents();
  } catch (ni_Error) {
    console.error('[niLoadRecData] 加载失败：', ni_Error);
    if (ni_List) {
      ni_List.innerHTML = '<div class="ni_empty">推荐列表加载失败，请确认已启动后端服务</div>';
    }
  }
}

/* ----------------------------------------------------------------
 * 五、页面初始化
 * ----------------------------------------------------------------
 * 栏目详情模式已移除：任何入口点节目都是进播放器；
 * 历史遗留的 category.html?id=… 链接也统一回落到推荐列表。
 * ---------------------------------------------------------------- */
document.addEventListener('DOMContentLoaded', function () {
  ni_LoadRecData();
});
