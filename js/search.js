/* ================================================================
 * search.js —— 搜索页逻辑
 * 项目：小宇宙 App 模仿（网页设计与开发三级项目）
 * 作者：倪紫微    学号：24002120421
 * 本次修改：2026-12-06 | 大模型：Kimi-K3.1-Pro
 * 创建时间：2026-10-12 13:10
 * 最后修改：2026-12-03 18:40（按参考 App 截图重做：搜搜看 / 挖分类 /
 *            搜索历史 / 底部迷你播放条）
 *
 * 功能：
 *   1. 服务端搜索：GET /api/search?kw=（同时匹配播客与单集）
 *   2. 搜索历史（localStorage，最多 10 条，去重置顶）
 *   3. 「搜搜看」「挖分类」词条点击即搜
 *   4. 关键词高亮（正则转义，防 XSS）
 *   5. 底部迷你播放条：复用 common.js 的全局组件（与其他页面一致）
 * ================================================================ */

/* 搜索页状态 */
const ni_SearchState = {
  history: [],
  keyword: '',
  result: { podcasts: [], episodes: [], total: 0 },
  searching: false
};

/* 首次进入（本地还没有历史记录键）时的演示历史，与参考截图一致 */
const ni_DEMO_HISTORY = ['自我进化论'];

/* ----------------------------------------------------------------
 * 一、工具：正则转义、关键词高亮、时间格式
 * ---------------------------------------------------------------- */
function ni_EscapeRegExp(ni_Text) {
  return String(ni_Text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function ni_HighlightKeyword(ni_Text, ni_Keyword) {
  const ni_Safe = ni_EscapeHtml(ni_Text);
  if (!ni_Keyword) return ni_Safe;

  const ni_Pattern = new RegExp('(' + ni_EscapeRegExp(ni_EscapeHtml(ni_Keyword)) + ')', 'gi');
  return ni_Safe.replace(ni_Pattern, '<span class="ni_search_hl">$1</span>');
}

/* ----------------------------------------------------------------
 * 二、搜索历史
 * ---------------------------------------------------------------- */
function ni_GetSearchHistory() {
  let ni_Raw = null;
  try {
    ni_Raw = localStorage.getItem(ni_KEY_SEARCH_HISTORY);
  } catch (ni_e) {
    return ni_DEMO_HISTORY.slice();
  }

  /* 第一次访问：写入演示历史（截图中的「自我进化论」） */
  if (ni_Raw === null) {
    try {
      localStorage.setItem(ni_KEY_SEARCH_HISTORY, JSON.stringify(ni_DEMO_HISTORY));
    } catch (ni_e) {
      /* 忽略隐私模式写入异常 */
    }
    return ni_DEMO_HISTORY.slice();
  }

  try {
    const ni_Parsed = JSON.parse(ni_Raw);
    return Array.isArray(ni_Parsed) ? ni_Parsed : [];
  } catch (ni_e) {
    return [];
  }
}

function ni_SaveSearchHistory(ni_History) {
  try {
    localStorage.setItem(ni_KEY_SEARCH_HISTORY, JSON.stringify(ni_History));
  } catch (ni_e) {
    /* 忽略 */
  }
}

function ni_AddSearchHistory(ni_Keyword) {
  const ni_Word = String(ni_Keyword).trim();
  if (!ni_Word) return;

  let ni_History = ni_GetSearchHistory().filter(function (ni_Item) {
    return ni_Item !== ni_Word;
  });
  ni_History.unshift(ni_Word);
  ni_History = ni_History.slice(0, 10);

  ni_SaveSearchHistory(ni_History);
  ni_SearchState.history = ni_History;
}

function ni_ClearSearchHistory() {
  /* 写入空数组而不是删除键：刷新后不会再次出现演示历史 */
  ni_SaveSearchHistory([]);
  ni_SearchState.history = [];
  ni_RenderSearchHistory();
  ni_ShowToast('已清空搜索历史');
}

function ni_RenderSearchHistory() {
  const ni_Wrap = document.querySelector('#ni_searchHistory');
  const ni_Section = document.querySelector('#ni_historySection');
  if (!ni_Wrap || !ni_Section) return;

  if (!ni_SearchState.history.length) {
    ni_Section.hidden = true;
    ni_Wrap.innerHTML = '';
    return;
  }

  ni_Section.hidden = false;
  ni_Wrap.innerHTML = ni_SearchState.history
    .map(function (ni_Word) {
      return '<button class="ni_chip" type="button" data-ni_word="' + ni_EscapeHtml(ni_Word) + '">' +
        ni_EscapeHtml(ni_Word) + '</button>';
    })
    .join('');
}

/* ----------------------------------------------------------------
 * 三、执行搜索（服务端接口）
 * ---------------------------------------------------------------- */
async function ni_DoSearch(ni_Keyword) {
  const ni_Word = String(ni_Keyword || '').trim();
  ni_SearchState.keyword = ni_Word;

  const ni_Before = document.querySelector('#ni_searchBefore');
  const ni_ResultSection = document.querySelector('#ni_resultSection');
  const ni_ResultWrap = document.querySelector('#ni_searchResult');
  const ni_ResultTitle = document.querySelector('#ni_resultTitle');

  /* 空关键词：回到搜索前的「搜搜看 / 挖分类 / 搜索历史」 */
  if (!ni_Word) {
    if (ni_Before) ni_Before.hidden = false;
    if (ni_ResultSection) ni_ResultSection.hidden = true;
    return;
  }

  if (ni_Before) ni_Before.hidden = true;
  if (ni_ResultSection) ni_ResultSection.hidden = false;
  if (ni_ResultTitle) ni_ResultTitle.textContent = '「' + ni_Word + '」的搜索结果';
  if (ni_ResultWrap) ni_ResultWrap.innerHTML = '<div class="ni_loading">正在搜索…</div>';

  ni_SearchState.searching = true;

  try {
    const ni_Data = await ni_SearchAll(ni_Word, { page: 1, size: 50 });

    /* 兼容后端可能返回的两种结构 */
    const ni_Podcasts = ni_Data.podcasts || (ni_Data.podcast && ni_Data.podcast.list) || [];
    const ni_Episodes = ni_Data.episodes || (ni_Data.episode && ni_Data.episode.list) || [];

    ni_SearchState.result = {
      podcasts: ni_Podcasts,
      episodes: ni_Episodes,
      total: ni_Podcasts.length + ni_Episodes.length
    };

    if (ni_ResultTitle) {
      ni_ResultTitle.textContent = '「' + ni_Word + '」的搜索结果（' + ni_SearchState.result.total + '）';
    }
  } catch (ni_Error) {
    console.error('[niDoSearch] 搜索失败：', ni_Error);
    if (ni_ResultWrap) {
      ni_ResultWrap.innerHTML = '<div class="ni_empty">搜索失败：' + ni_EscapeHtml(ni_Error.message) + '</div>';
    }
    ni_SearchState.searching = false;
    return;
  }

  ni_SearchState.searching = false;
  ni_RenderSearchResult();
}

/* ----------------------------------------------------------------
 * 四、渲染搜索结果
 * ---------------------------------------------------------------- */
function ni_RenderSearchResult() {
  const ni_Wrap = document.querySelector('#ni_searchResult');
  if (!ni_Wrap) return;

  const ni_Keyword = ni_SearchState.keyword;
  const ni_Pods = ni_SearchState.result.podcasts;
  const ni_Eps = ni_SearchState.result.episodes;

  if (!ni_Pods.length && !ni_Eps.length) {
    ni_Wrap.innerHTML = '<div class="ni_empty">没有找到与「' + ni_EscapeHtml(ni_Keyword) + '」相关的内容，换个关键词试试</div>';
    return;
  }

  let ni_Html = '';

  /* 栏目结果 */
  if (ni_Pods.length) {
    ni_Html +=
      '<div class="ni_search_group_title">相关栏目<span>' + ni_Pods.length + '</span></div>' +
      '<div class="ni_search_result_list">' +
      ni_Pods
        .map(function (ni_Pod) {
          return (
            '<div class="ni_search_result_item" data-ni_open-pod="' + ni_EscapeHtml(ni_Pod.id) + '">' +
              '<div class="ni_search_result_cover"><img src="' + ni_EscapeHtml(ni_Pod.cover) + '" alt=""></div>' +
              '<div class="ni_search_result_main">' +
                '<div class="ni_search_result_title">' + ni_HighlightKeyword(ni_Pod.name, ni_Keyword) + '</div>' +
                '<div class="ni_search_result_meta">播客 · ' + ni_EscapeHtml(ni_Pod.host || '未知主播') +
                  ' · ' + ni_FormatCount(ni_Pod.subscriberCount) + ' 订阅</div>' +
              '</div>' +
            '</div>'
          );
        })
        .join('') +
      '</div>';
  }

  /* 单集结果 */
  if (ni_Eps.length) {
    ni_Html +=
      '<div class="ni_search_group_title">相关单集<span>' + ni_Eps.length + '</span></div>' +
      '<div class="ni_search_result_list">' +
      ni_Eps
        .map(function (ni_Ep) {
          return (
            '<div class="ni_search_result_item" data-ni_goto-ep="' + ni_EscapeHtml(ni_Ep.id) + '">' +
              '<div class="ni_search_result_cover"><img src="' + ni_EscapeHtml(ni_Ep.cover) + '" alt=""></div>' +
              '<div class="ni_search_result_main">' +
                '<div class="ni_search_result_title">' + ni_HighlightKeyword(ni_Ep.title, ni_Keyword) + '</div>' +
                '<div class="ni_search_result_meta">' + ni_EscapeHtml(ni_Ep.podcastName) +
                  ' · ' + ni_FormatDuration(ni_Ep.duration) + '</div>' +
              '</div>' +
            '</div>'
          );
        })
        .join('') +
      '</div>';
  }

  ni_Wrap.innerHTML = ni_Html;
}

/* ----------------------------------------------------------------
 * 五、输入与交互
 * ---------------------------------------------------------------- */
function ni_SubmitKeyword(ni_Value, ni_Record) {
  const ni_Word = String(ni_Value || '').trim();
  const ni_Input = document.querySelector('#ni_searchInput');
  const ni_Clear = document.querySelector('#ni_searchClear');

  if (ni_Input) ni_Input.value = ni_Word;
  if (ni_Clear) ni_Clear.classList.toggle('ni_search_clear_on', !!ni_Word);

  if (ni_Record && ni_Word) {
    ni_AddSearchHistory(ni_Word);
    ni_RenderSearchHistory();
  }

  ni_DoSearch(ni_Word);
}

function ni_InitSearchInput() {
  const ni_Input = document.querySelector('#ni_searchInput');
  const ni_Clear = document.querySelector('#ni_searchClear');
  if (!ni_Input) return;

  /* 停止输入 350ms 后自动搜索（防抖） */
  const ni_Debounced = ni_Debounce(function () {
    ni_DoSearch(ni_Input.value);
  }, 350);

  ni_Input.addEventListener('input', function () {
    if (ni_Clear) ni_Clear.classList.toggle('ni_search_clear_on', !!ni_Input.value);
    ni_Debounced();
  });

  ni_Input.addEventListener('keydown', function (ni_Event) {
    if (ni_Event.key === 'Enter') {
      ni_Event.preventDefault();
      ni_SubmitKeyword(ni_Input.value, true);
      ni_Input.blur();
    }
  });

  if (ni_Clear) {
    ni_Clear.addEventListener('click', function () {
      ni_Input.value = '';
      ni_Clear.classList.remove('ni_search_clear_on');
      ni_SubmitKeyword('', false);
      ni_Input.focus();
    });
  }
}

/* 「搜搜看」「挖分类」「搜索历史」词条点击 */
function ni_InitKeywordClick() {
  document.addEventListener('click', function (ni_Event) {
    const ni_Tag = ni_Event.target.closest('[data-ni_word]');
    if (ni_Tag) {
      ni_SubmitKeyword(ni_Tag.getAttribute('data-ni_word'), true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (ni_Event.target.closest('#ni_clearHistory')) {
      ni_ClearSearchHistory();
    }
  });
}

/* 结果条目点击跳转 */
function ni_InitResultClick() {
  const ni_Wrap = document.querySelector('#ni_searchResult');
  if (!ni_Wrap) return;

  ni_Wrap.addEventListener('click', function (ni_Event) {
    /* 「相关栏目」条目带 data-ni_open-pod，由 common.js 的全局委托
     * 统一跳播放器（该栏目最新一集），这里只处理单集结果。 */
    const ni_EpItem = ni_Event.target.closest('[data-ni_goto-ep]');
    if (ni_EpItem) {
      window.location.href = 'player.html?id=' + encodeURIComponent(ni_EpItem.getAttribute('data-ni_goto-ep'));
    }
  });
}

/* 右上角「返回」 */
function ni_InitBack() {
  const ni_Back = document.querySelector('#ni_searchBack');
  if (!ni_Back) return;

  ni_Back.addEventListener('click', function () {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      window.location.href = 'index.html';
    }
  });
}

/* ----------------------------------------------------------------
 * 七、页面初始化
 * ---------------------------------------------------------------- */
document.addEventListener('DOMContentLoaded', function () {
  ni_SearchState.history = ni_GetSearchHistory();
  ni_RenderSearchHistory();
  ni_InitSearchInput();
  ni_InitKeywordClick();
  ni_InitResultClick();
  ni_InitBack();

  /* URL 带 kw 参数时直接出结果（供页头搜索与分享链接使用） */
  const ni_UrlKeyword = ni_GetQuery('kw');
  if (ni_UrlKeyword) {
    ni_SubmitKeyword(ni_UrlKeyword, false);
  }
});
