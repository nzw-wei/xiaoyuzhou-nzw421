/* ================================================================
 * admin.js —— 内容管理后台逻辑
 * 项目：小宇宙 App 模仿（网页设计与开发三级项目）
 * 作者：倪紫微    学号：24002120421
 * 本次修改：2026-12-06 | 大模型：Kimi-K3.1-Pro
 * 创建时间：2026-10-10 20:30
 * 最后修改：2026-12-04 16:20（非管理员改为就地提示，不再跳登录页）
 *
 * 功能清单：
 *   一、访问拦截（未登录 / 非管理员：内容区就地显示提示卡，不跳转）
 *   二、面板切换（仪表盘 / 播客 / 单集 / 用户）
 *   三、仪表盘：4 个统计卡 + 3 张 Canvas 图表 + 1 组进度条
 *   四、列表：搜索、状态筛选、分页、渲染
 *   五、新增 / 编辑弹窗（字段由实体配置动态生成）
 *   六、删除二次确认
 *   七、工具函数（分页器、状态徽标、日期格式化、防抖）
 *
 * 图表全部使用原生 Canvas 2D 绘制，不引入任何第三方库（任务书禁 CDN）。
 * ================================================================ */

/* ================================================================
 * 零、常量与状态
 * ================================================================ */

/* 审核状态元信息 */
const ni_ADMIN_STATUS = {
  pass: { text: '已通过', cls: 'ni_admin_tag_pass' },
  pending: { text: '待审核', cls: 'ni_admin_tag_pending' },
  reject: { text: '已驳回', cls: 'ni_admin_tag_reject' }
};

/* 实体配置：决定表格列、表单字段、接口路径
 *   table：表格渲染函数名（见第六节）
 *   form ：表单字段（用于动态生成弹窗） */
const ni_ADMIN_ENTITIES = {
  podcasts: {
    label: '播客',
    table: 'ni_podcast',
    alias: 'podcasts',
    form: [
      { key: 'name', label: '播客名称', type: 'text', required: true, full: false, placeholder: '如：科技早知道' },
      { key: 'host', label: '主播', type: 'text', required: true, full: false, placeholder: '如：李知远' },
      { key: 'cover', label: '封面路径', type: 'text', required: false, full: true, placeholder: '../images/cover-01.svg' },
      { key: 'subscriberCount', label: '订阅数', type: 'number', required: false, full: false },
      { key: 'episodeCount', label: '单集数', type: 'number', required: false, full: false },
      { key: 'updateFrequency', label: '更新频率', type: 'text', required: false, full: true, placeholder: '如：每周二、周四更新' },
      { key: 'description', label: '播客简介', type: 'textarea', required: false, full: true }
    ]
  },
  episodes: {
    label: '单集',
    table: 'ni_episode',
    alias: 'episodes',
    form: [
      { key: 'title', label: '单集标题', type: 'text', required: true, full: true, placeholder: '请输入单集标题' },
      { key: 'podcastId', label: '所属播客', type: 'select', required: true, full: false, options: [] },
      { key: 'author', label: '主播', type: 'text', required: false, full: false },
      { key: 'duration', label: '时长（秒）', type: 'number', required: false, full: false, placeholder: '如 3245' },
      { key: 'status', label: '审核状态', type: 'select', required: false, full: false, options: [
        { value: 'pass', text: '已通过' },
        { value: 'pending', text: '待审核' },
        { value: 'reject', text: '已驳回' }
      ] },
      { key: 'playCount', label: '播放量', type: 'number', required: false, full: false },
      { key: 'likeCount', label: '点赞数', type: 'number', required: false, full: false },
      { key: 'publishTime', label: '发布时间', type: 'datetime-local', required: false, full: true },
      { key: 'description', label: '单集简介', type: 'textarea', required: false, full: true },
      { key: 'chapters', label: '章节（JSON 数组）', type: 'textarea', required: false, full: true, placeholder: '如 [{"time":120,"title":"开场"}]' }
    ]
  },
  users: {
    label: '用户',
    table: 'ni_user',
    alias: 'users',
    /* 用户主键不是 id，而是 userId；删除 / 修改时要用数字 id */
    form: [
      { key: 'username', label: '用户名', type: 'text', required: true, full: false, placeholder: '4-20 位字母、数字或下划线', only: 'create' },
      { key: 'nickname', label: '昵称', type: 'text', required: true, full: false },
      { key: 'password', label: '密码', type: 'password', required: false, full: false, placeholder: '留空则不修改' },
      { key: 'email', label: '邮箱', type: 'text', required: false, full: false },
      { key: 'phone', label: '手机号', type: 'text', required: false, full: false },
      { key: 'role', label: '角色', type: 'select', required: false, full: false, options: [
        { value: 'user', text: '普通用户' },
        { value: 'admin', text: '管理员' }
      ] },
      { key: 'signature', label: '个性签名', type: 'text', required: false, full: true }
    ]
  }
};

/* 每个面板的列表状态 */
const ni_AdminState = {
  panel: 'dash',
  dashLoaded: false,
  lists: {
    podcasts: { page: 1, size: 8, kw: '', status: 'all', total: 0, list: [] },
    episodes: { page: 1, size: 8, kw: '', status: 'all', total: 0, list: [] },
    users: { page: 1, size: 8, kw: '', status: 'all', total: 0, list: [] }
  },
  /* 弹窗状态 */
  modal: { entity: '', mode: 'create', row: null },
  /* 待删除记录 */
  deleting: { entity: '', row: null },
  /* 播客下拉缓存（新增单集时用） */
  podcastOptions: [],
  /* 用户对象（用于判断是否可删除自己） */
  me: null,
  /* 知识库（LLM 实验 · RAG）列表状态 */
  kb: { page: 1, size: 8, kw: '', total: 0, list: [], uploading: false }
};

/* 图表配色：红 / 橙 / 青 / 紫 / 蓝，与全站主色一致 */
const ni_CHART_COLORS = ['#7bb4e8', '#e8a13c', '#37b26c', '#6b5bd2', '#3a8ee6', '#d95fd0', '#8a8f99'];

/* ================================================================
 * 一、登录拦截
 * ================================================================ */

/* 无权限 / 未登录时的页面内提示：不跳转，就地显示一张说明卡。
 * 之前是跳 login.html，而登录页发现「已登录」又跳回后台，
 * 普通用户点后台就会在两个页面之间来回打转，因此改成原地拦截。 */
function ni_AdminShowDenied(ni_Title, ni_Desc, ni_Actions) {
  const ni_Body = document.querySelector('.ni_admin_body');
  const ni_Wrap = ni_Body || document.body;
  const ni_User = (typeof ni_GetUser === 'function' ? ni_GetUser() : null) || {};

  let ni_Who = '';
  if (ni_User.username) {
    ni_Who = '当前登录：' + (ni_User.nickname || ni_User.username) +
      '（' + (ni_User.role === 'admin' ? '管理员' : '普通用户') + '）';
  }

  ni_Wrap.innerHTML =
    '<div class="ni_admin_deny">' +
      '<div class="ni_admin_deny_card">' +
        '<span class="ni_admin_deny_icon" aria-hidden="true">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M12 2.6l8 3.4v6.1c0 4.9-3.3 8.6-8 9.3-4.7-.7-8-4.4-8-9.3V6z"/>' +
            '<path d="M12 8.4v4.2"/><path d="M12 15.9h.01"/>' +
          '</svg>' +
        '</span>' +
        '<h1 class="ni_admin_deny_title">' + ni_EscapeHtml(ni_Title) + '</h1>' +
        '<p class="ni_admin_deny_desc">' + ni_EscapeHtml(ni_Desc) + '</p>' +
        (ni_Who ? '<p class="ni_admin_deny_who">' + ni_EscapeHtml(ni_Who) + '</p>' : '') +
        '<div class="ni_admin_deny_actions">' + ni_Actions + '</div>' +
      '</div>' +
    '</div>';
}

function ni_AdminGuard() {
  if (!ni_IsLoggedIn()) {
    ni_AdminShowDenied(
      '请先登录',
      '内容管理后台需要管理员账号才能进入，请先登录后再试。',
      '<a class="ni_admin_btn" href="login.html?redirect=' + encodeURIComponent('admin.html') + '">去登录</a>' +
      '<a class="ni_admin_btn ni_admin_btn_ghost" href="index.html">返回前台</a>'
    );
    return false;
  }

  /* 已登录但非管理员：前台注册的新用户默认是 user 角色，不能放进来。
   * 后端接口同样有 403 兜底，这里提前拦一层并就地提示，不做跳转。 */
  const ni_User = ni_GetUser();
  if (!ni_User || ni_User.role !== 'admin') {
    ni_AdminShowDenied(
      '无权限访问',
      '当前账号是普通用户，没有内容管理后台的访问权限。如需管理内容，请使用管理员账号登录。',
      '<a class="ni_admin_btn" href="index.html">返回前台首页</a>' +
      '<a class="ni_admin_btn ni_admin_btn_ghost" href="profile.html">回到个人页</a>'
    );
    return false;
  }

  return true;
}

/* ================================================================
 * 二、工具函数
 * ================================================================ */

/* 日期时间格式化：2026-09-28T08:30:00 -> 2026-09-28 08:30 */
function ni_AdminDateTime(ni_Value) {
  if (!ni_Value) return '—';
  const ni_Text = String(ni_Value).replace('T', ' ');
  return ni_Text.slice(0, 16);
}

/* 只保留日期 */
function ni_AdminDate(ni_Value) {
  if (!ni_Value) return '—';
  return String(ni_Value).replace('T', ' ').slice(0, 10);
}

/* 状态徽标 HTML */
function ni_AdminStatusTag(ni_Status) {
  const ni_Meta = ni_ADMIN_STATUS[ni_Status] || { text: ni_Status || '未知', cls: 'ni_admin_tag_user' };
  return '<span class="ni_admin_tag ' + ni_Meta.cls + '">' + ni_EscapeHtml(ni_Meta.text) + '</span>';
}

/* 分页器渲染：总条数 + 上一页 / 页码 / 下一页 */
function ni_AdminRenderPager(ni_El, ni_State, ni_OnChange) {
  if (!ni_El) return;
  const ni_TotalPages = Math.max(1, Math.ceil(ni_State.total / ni_State.size));
  const ni_Page = Math.min(ni_State.page, ni_TotalPages);

  if (ni_State.total === 0) {
    ni_El.innerHTML = '';
    return;
  }

  /* 页码窗口：当前页前后各 2 页 */
  let ni_Start = Math.max(1, ni_Page - 2);
  let ni_End = Math.min(ni_TotalPages, ni_Start + 4);
  ni_Start = Math.max(1, ni_End - 4);

  let ni_Html = '<button class="ni_admin_pager_btn" type="button" data-ni_page="prev"' +
    (ni_Page <= 1 ? ' disabled' : '') + '>上一页</button>';

  for (let ni_Index = ni_Start; ni_Index <= ni_End; ni_Index++) {
    ni_Html += '<button class="ni_admin_pager_btn' + (ni_Index === ni_Page ? ' ni_admin_pager_btn_active' : '') +
      '" type="button" data-ni_page="' + ni_Index + '">' + ni_Index + '</button>';
  }

  ni_Html += '<button class="ni_admin_pager_btn" type="button" data-ni_page="next"' +
    (ni_Page >= ni_TotalPages ? ' disabled' : '') + '>下一页</button>';
  ni_Html += '<span class="ni_admin_pager_info">共 ' + ni_State.total + ' 条 / ' + ni_TotalPages + ' 页</span>';

  ni_El.innerHTML = ni_Html;

  ni_El.querySelectorAll('[data-ni_page]').forEach(function (ni_Btn) {
    ni_Btn.addEventListener('click', function () {
      const ni_Val = ni_Btn.getAttribute('data-ni_page');
      let ni_Target = ni_Page;
      if (ni_Val === 'prev') ni_Target = ni_Page - 1;
      else if (ni_Val === 'next') ni_Target = ni_Page + 1;
      else ni_Target = parseInt(ni_Val, 10);

      ni_Target = Math.min(ni_TotalPages, Math.max(1, ni_Target));
      if (ni_Target === ni_Page) return;
      ni_State.page = ni_Target;
      ni_OnChange();
    });
  });
}

/* 表格空态 */
function ni_AdminEmptyRow(ni_Colspan, ni_Text) {
  return '<tr><td colspan="' + ni_Colspan + '"><div class="ni_empty">' +
    ni_EscapeHtml(ni_Text || '暂无数据') + '</div></td></tr>';
}

/* 接口状态徽标 */
function ni_AdminSetApiState(ni_Error) {
  const ni_El = document.querySelector('#ni_adminApiState');
  if (!ni_El) return;
  ni_El.textContent = ni_Error ? '接口异常' : '接口就绪';
  ni_El.classList.toggle('ni_admin_api_state_error', !!ni_Error);
}

/* ================================================================
 * 三、面板切换
 * ================================================================ */
function ni_AdminSwitchPanel(ni_Panel) {
  ni_AdminState.panel = ni_Panel;

  /* 菜单高亮 + 面板显隐：用「先全部清除，再给目标加上」的写法，
   * 避免 toggle 在某些浏览器里残留多个高亮项 */
  const ni_Items = document.querySelectorAll('.ni_admin_menu_item');
  for (let ni_Index = 0; ni_Index < ni_Items.length; ni_Index++) {
    ni_Items[ni_Index].classList.remove('ni_admin_menu_item_active');
    if (ni_Items[ni_Index].getAttribute('data-ni_panel') === ni_Panel) {
      ni_Items[ni_Index].classList.add('ni_admin_menu_item_active');
    }
  }

  const ni_Sections = document.querySelectorAll('.ni_admin_panel');
  for (let ni_Index = 0; ni_Index < ni_Sections.length; ni_Index++) {
    const ni_Match = ni_Sections[ni_Index].getAttribute('data-ni_panel') === ni_Panel;
    ni_Sections[ni_Index].classList.toggle('ni_admin_panel_hide', !ni_Match);
  }

  /* 懒加载：首次进入某面板时才请求数据 */
  if (ni_Panel === 'dash' && !ni_AdminState.dashLoaded) {
    ni_AdminLoadDashboard();
  } else if (ni_Panel === 'kb') {
    ni_KbLoadHealth();
    ni_KbLoadList();
  } else if (ni_Panel !== 'dash') {
    ni_AdminLoadList(ni_Panel);
  }

  /* 切换面板后图表需要重新按容器尺寸绘制 */
  if (ni_Panel === 'dash' && ni_AdminState.dashLoaded) {
    requestAnimationFrame(ni_AdminRedrawCharts);
  }

  /* 记忆当前面板，刷新后保持 */
  try {
    sessionStorage.setItem('ni_admin_panel', ni_Panel);
  } catch (ni_e) {
    /* 忽略 */
  }
}

/* ================================================================
 * 四、仪表盘
 * ================================================================ */
const ni_AdminChartData = { byPodcast: [], byCategory: [], recent: [], summary: {} };

async function ni_AdminLoadDashboard() {
  try {
    const ni_Data = await ni_FetchStatOverview();
    ni_AdminSetApiState(false);

    ni_AdminChartData.byPodcast = ni_Data.byPodcast || [];
    ni_AdminChartData.byCategory = ni_Data.byCategory || [];
    ni_AdminChartData.recent = ni_Data.recent || [];
    ni_AdminChartData.summary = ni_Data.summary || {};
    ni_AdminState.dashLoaded = true;

    ni_AdminRenderSummary(ni_AdminChartData.summary);
    ni_AdminRedrawCharts();
  } catch (ni_Error) {
    ni_AdminSetApiState(true);
    ni_ShowToast('统计数据加载失败：' + ni_Error.message);
  }
}

/* 渲染 4 个统计卡 */
function ni_AdminRenderSummary(ni_Summary) {
  const ni_Set = function (ni_Id, ni_Text) {
    const ni_El = document.querySelector('#' + ni_Id);
    if (ni_El) ni_El.textContent = ni_Text;
  };

  /* 数字滚动动画：从 0 数到目标值，让数据「活」起来 */
  const ni_AnimateNumber = function (ni_Id, ni_Target) {
    const ni_El = document.querySelector('#' + ni_Id);
    if (!ni_El) return;
    const ni_End = Number(ni_Target) || 0;
    const ni_Duration = 620;
    const ni_StartTime = performance.now();

    function ni_Step(ni_Now) {
      const ni_Progress = Math.min(1, (ni_Now - ni_StartTime) / ni_Duration);
      /* easeOutCubic */
      const ni_Eased = 1 - Math.pow(1 - ni_Progress, 3);
      ni_El.textContent = Math.round(ni_End * ni_Eased);
      if (ni_Progress < 1) requestAnimationFrame(ni_Step);
    }
    requestAnimationFrame(ni_Step);
  };

  ni_AnimateNumber('ni_statTotal', ni_Summary.total || 0);
  ni_AnimateNumber('ni_statPending', ni_Summary.pending || 0);
  ni_AnimateNumber('ni_statComment', ni_Summary.commentCount || 0);

  ni_Set('ni_statPodUser', (ni_Summary.podcastCount || 0) + ' / ' + (ni_Summary.userCount || 0));

  /* 左侧菜单的待审核角标 */
  const ni_Badge = document.querySelector('#ni_adminPendingBadge');
  if (ni_Badge) {
    const ni_Pending = Number(ni_Summary.pending) || 0;
    ni_Badge.textContent = ni_Pending;
    ni_Badge.classList.toggle('ni_admin_menu_badge_zero', ni_Pending === 0);
  }

  /* 审核状态分布进度条 */
  ni_AdminRenderStatusBars(ni_Summary);
}

/* 审核状态进度条（真实的 pass / pending / reject 计数） */
function ni_AdminRenderStatusBars(ni_Summary) {
  const ni_Wrap = document.querySelector('#ni_chartStatus');
  if (!ni_Wrap) return;

  const ni_Total = Math.max(1, Number(ni_Summary.total) || 0);
  const ni_Rows = [
    { key: 'pass', name: '已通过', value: Number(ni_Summary.pass) || 0, cls: 'ni_admin_bar_fill_pass' },
    { key: 'pending', name: '待审核', value: Number(ni_Summary.pending) || 0, cls: 'ni_admin_bar_fill_pending' },
    { key: 'reject', name: '已驳回', value: Number(ni_Summary.reject) || 0, cls: 'ni_admin_bar_fill_reject' }
  ];

  ni_Wrap.innerHTML = ni_Rows.map(function (ni_Row) {
    const ni_Percent = Math.round((ni_Row.value / ni_Total) * 100);
    return '<div class="ni_admin_bar_row">' +
      '<div class="ni_admin_bar_head"><span>' + ni_Row.name + '</span>' +
      '<b>' + ni_Row.value + ' 条 · ' + ni_Percent + '%</b></div>' +
      '<div class="ni_admin_bar_track">' +
      '<div class="ni_admin_bar_fill ' + ni_Row.cls + '" data-ni_width="' + ni_Percent + '"></div>' +
      '</div></div>';
  }).join('');

  /* 下一帧设置宽度，触发 CSS 过渡动画 */
  requestAnimationFrame(function () {
    ni_Wrap.querySelectorAll('[data-ni_width]').forEach(function (ni_Bar) {
      ni_Bar.style.width = ni_Bar.getAttribute('data-ni_width') + '%';
    });
  });
}

/* 统一重绘所有 Canvas 图表 */
function ni_AdminRedrawCharts() {
  ni_AdminDrawBarChart();
  ni_AdminDrawDonutChart();
  ni_AdminDrawLineChart();
}

/* 准备 Canvas：按 CSS 实际尺寸与设备像素比设置，避免模糊 */
function ni_AdminPrepareCanvas(ni_Canvas) {
  if (!ni_Canvas) return null;
  const ni_Rect = ni_Canvas.getBoundingClientRect();
  const ni_Dpr = window.devicePixelRatio || 1;
  const ni_Width = Math.max(200, Math.round(ni_Rect.width));
  const ni_Height = Math.max(160, Math.round(ni_Rect.height || 260));

  ni_Canvas.width = Math.round(ni_Width * ni_Dpr);
  ni_Canvas.height = Math.round(ni_Height * ni_Dpr);

  const ni_Ctx = ni_Canvas.getContext('2d');
  ni_Ctx.setTransform(ni_Dpr, 0, 0, ni_Dpr, 0, 0);
  ni_Ctx.clearRect(0, 0, ni_Width, ni_Height);

  return { ctx: ni_Ctx, w: ni_Width, h: ni_Height };
}

/* 读取主题相关颜色（深色模式下坐标轴文字要变浅） */
function ni_AdminThemeColors() {
  const ni_IsDark = document.body.classList.contains('ni_theme_dark');
  return {
    text: ni_IsDark ? '#c9c9d1' : '#6b7080',
    line: ni_IsDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)',
    accent: '#7bb4e8'
  };
}

/* ----------------------------------------------------------------
 * 图表 1：柱状图（各播客单集数量）
 * ---------------------------------------------------------------- */
function ni_AdminDrawBarChart() {
  const ni_Canvas = document.querySelector('#ni_chartPodcast');
  if (!ni_Canvas) return;
  const ni_Env = ni_AdminPrepareCanvas(ni_Canvas);
  if (!ni_Env) return;

  const ni_Ctx = ni_Env.ctx;
  /* 窄屏（手机上打开后台）只画前 8 个栏目，否则横轴文字挤成一团 */
  let ni_Data = ni_AdminChartData.byPodcast;
  if (ni_Env.w < 520 && ni_Data.length > 8) ni_Data = ni_Data.slice(0, 8);

  if (!ni_Data.length) {
    ni_AdminDrawEmpty(ni_Ctx, ni_Env.w, ni_Env.h, '暂无播客数据');
    return;
  }

  const ni_Color = ni_AdminThemeColors();
  const ni_PadL = 44;
  const ni_PadR = 16;
  const ni_PadT = 20;
  /* 窄屏画布很矮，不做斜排，改为隔一个标一次 */
  const ni_Narrow = ni_Env.w < 520;
  /* 栏目多于 7 个时横轴文字改为斜排，需要更低的留白 */
  const ni_Many = ni_Data.length > 7 && !ni_Narrow;
  const ni_PadB = ni_Many ? 82 : 44;
  const ni_ChartW = ni_Env.w - ni_PadL - ni_PadR;
  const ni_ChartH = ni_Env.h - ni_PadT - ni_PadB;

  const ni_Max = Math.max.apply(null, ni_Data.map(function (ni_D) { return ni_D.value; })) || 1;
  /* 纵轴取整到易读刻度 */
  const ni_Step = Math.max(1, Math.ceil(ni_Max / 4));
  const ni_Top = ni_Step * 4;

  /* 横向网格线 + 纵轴刻度 */
  ni_Ctx.font = '12px -apple-system, "Microsoft YaHei", sans-serif';
  ni_Ctx.textAlign = 'right';
  ni_Ctx.textBaseline = 'middle';
  for (let ni_Index = 0; ni_Index <= 4; ni_Index++) {
    const ni_Value = ni_Top - ni_Index * ni_Step;
    const ni_Y = ni_PadT + (ni_ChartH / 4) * ni_Index;
    ni_Ctx.strokeStyle = ni_Color.line;
    ni_Ctx.lineWidth = 1;
    ni_Ctx.beginPath();
    ni_Ctx.moveTo(ni_PadL, ni_Y + 0.5);
    ni_Ctx.lineTo(ni_PadL + ni_ChartW, ni_Y + 0.5);
    ni_Ctx.stroke();

    ni_Ctx.fillStyle = ni_Color.text;
    ni_Ctx.fillText(String(ni_Value), ni_PadL - 10, ni_Y);
  }

  /* 柱体 */
  const ni_Slot = ni_ChartW / ni_Data.length;
  const ni_BarW = Math.min(56, ni_Slot * 0.52);

  ni_Data.forEach(function (ni_Item, ni_Index) {
    const ni_CenterX = ni_PadL + ni_Slot * ni_Index + ni_Slot / 2;
    const ni_BarH = ni_Top ? (ni_Item.value / ni_Top) * ni_ChartH : 0;
    const ni_X = ni_CenterX - ni_BarW / 2;
    const ni_Y = ni_PadT + ni_ChartH - ni_BarH;

    /* 渐变让柱体有体积感（纯 Canvas 绘制，无图片） */
    const ni_Grad = ni_Ctx.createLinearGradient(0, ni_Y, 0, ni_PadT + ni_ChartH);
    ni_Grad.addColorStop(0, ni_CHART_COLORS[ni_Index % ni_CHART_COLORS.length]);
    ni_Grad.addColorStop(1, 'rgba(123, 180, 232, 0.28)');
    ni_Ctx.fillStyle = ni_Grad;

    /* 圆角矩形 */
    const ni_R = Math.min(6, ni_BarW / 2);
    ni_Ctx.beginPath();
    ni_Ctx.moveTo(ni_X, ni_PadT + ni_ChartH);
    ni_Ctx.lineTo(ni_X, ni_Y + ni_R);
    ni_Ctx.quadraticCurveTo(ni_X, ni_Y, ni_X + ni_R, ni_Y);
    ni_Ctx.lineTo(ni_X + ni_BarW - ni_R, ni_Y);
    ni_Ctx.quadraticCurveTo(ni_X + ni_BarW, ni_Y, ni_X + ni_BarW, ni_Y + ni_R);
    ni_Ctx.lineTo(ni_X + ni_BarW, ni_PadT + ni_ChartH);
    ni_Ctx.closePath();
    ni_Ctx.fill();

    /* 数值标签 */
    ni_Ctx.fillStyle = ni_Color.text;
    ni_Ctx.textAlign = 'center';
    ni_Ctx.textBaseline = 'bottom';
    ni_Ctx.fillText(String(ni_Item.value), ni_CenterX, ni_Y - 6);

    /* 横轴名称：过长截断；栏目多时斜排，窄屏则隔一个标一次 */
    let ni_Name = ni_Item.name || '';
    const ni_MaxLen = ni_Narrow ? 5 : 10;
    if (ni_Name.length > ni_MaxLen) ni_Name = ni_Name.slice(0, ni_MaxLen) + '…';
    ni_Ctx.fillStyle = ni_Color.text;

    if (ni_Narrow && ni_Index % 2 !== 0) {
      /* 窄屏隔一个标一次，避免文字互相压住 */
    } else if (ni_Many) {
      ni_Ctx.save();
      ni_Ctx.translate(ni_CenterX + 2, ni_PadT + ni_ChartH + 8);
      ni_Ctx.rotate(-Math.PI / 4.6);
      ni_Ctx.textAlign = 'right';
      ni_Ctx.textBaseline = 'middle';
      ni_Ctx.font = '11px -apple-system, "Microsoft YaHei", sans-serif';
      ni_Ctx.fillText(ni_Name, 0, 0);
      ni_Ctx.restore();
    } else {
      ni_Ctx.textAlign = 'center';
      ni_Ctx.textBaseline = 'top';
      ni_Ctx.font = '11px -apple-system, "Microsoft YaHei", sans-serif';
      ni_Ctx.fillText(ni_Name, ni_CenterX, ni_PadT + ni_ChartH + 12);
    }
  });

  /* 底线 */
  ni_Ctx.strokeStyle = ni_Color.line;
  ni_Ctx.beginPath();
  ni_Ctx.moveTo(ni_PadL, ni_PadT + ni_ChartH + 0.5);
  ni_Ctx.lineTo(ni_PadL + ni_ChartW, ni_PadT + ni_ChartH + 0.5);
  ni_Ctx.stroke();
}

/* ----------------------------------------------------------------
 * 图表 2：环形图（分类内容占比）
 * ---------------------------------------------------------------- */
function ni_AdminDrawDonutChart() {
  const ni_Canvas = document.querySelector('#ni_chartCategory');
  const ni_Legend = document.querySelector('#ni_chartCategoryLegend');
  if (!ni_Canvas) return;

  const ni_Env = ni_AdminPrepareCanvas(ni_Canvas);
  if (!ni_Env) return;

  const ni_Ctx = ni_Env.ctx;
  const ni_Data = ni_AdminChartData.byCategory.filter(function (ni_D) { return ni_D.value > 0; });

  if (!ni_Data.length) {
    ni_AdminDrawEmpty(ni_Ctx, ni_Env.w, ni_Env.h, '暂无分类数据');
    if (ni_Legend) ni_Legend.innerHTML = '';
    return;
  }

  const ni_Color = ni_AdminThemeColors();
  const ni_Total = ni_Data.reduce(function (ni_Sum, ni_D) { return ni_Sum + ni_D.value; }, 0);
  const ni_Cx = ni_Env.w / 2;
  const ni_Cy = ni_Env.h / 2;
  const ni_Outer = Math.min(ni_Env.w, ni_Env.h) / 2 - 12;
  const ni_Inner = ni_Outer * 0.62;

  let ni_Angle = -Math.PI / 2;

  ni_Data.forEach(function (ni_Item, ni_Index) {
    const ni_Sweep = (ni_Item.value / ni_Total) * Math.PI * 2;
    ni_Ctx.beginPath();
    ni_Ctx.arc(ni_Cx, ni_Cy, ni_Outer, ni_Angle, ni_Angle + ni_Sweep);
    ni_Ctx.arc(ni_Cx, ni_Cy, ni_Inner, ni_Angle + ni_Sweep, ni_Angle, true);
    ni_Ctx.closePath();
    ni_Ctx.fillStyle = ni_CHART_COLORS[ni_Index % ni_CHART_COLORS.length];
    ni_Ctx.fill();

    /* 扇区之间留白缝 */
    ni_Ctx.strokeStyle = document.body.classList.contains('ni_theme_dark') ? '#17171b' : '#ffffff';
    ni_Ctx.lineWidth = 2;
    ni_Ctx.stroke();

    ni_Angle += ni_Sweep;
  });

  /* 中心总量 */
  ni_Ctx.fillStyle = ni_Color.text;
  ni_Ctx.textAlign = 'center';
  ni_Ctx.textBaseline = 'middle';
  ni_Ctx.font = '600 22px -apple-system, "Microsoft YaHei", sans-serif';
  ni_Ctx.fillText(String(ni_Total), ni_Cx, ni_Cy - 6);
  ni_Ctx.font = '12px -apple-system, "Microsoft YaHei", sans-serif';
  ni_Ctx.fillText('单集总数', ni_Cx, ni_Cy + 16);

  /* 图例 */
  if (ni_Legend) {
    ni_Legend.innerHTML = ni_Data.map(function (ni_Item, ni_Index) {
      const ni_Percent = Math.round((ni_Item.value / ni_Total) * 100);
      return '<div class="ni_admin_legend_item">' +
        '<span class="ni_admin_legend_dot" style="background:' + ni_CHART_COLORS[ni_Index % ni_CHART_COLORS.length] + '"></span>' +
        '<span class="ni_admin_legend_name" title="' + ni_EscapeHtml(ni_Item.name) + '">' + ni_EscapeHtml(ni_Item.name) + '</span>' +
        '<span class="ni_admin_legend_value">' + ni_Item.value + ' · ' + ni_Percent + '%</span>' +
        '</div>';
    }).join('');
  }
}

/* ----------------------------------------------------------------
 * 图表 3：折线图（各日期发布量）
 * ---------------------------------------------------------------- */
function ni_AdminDrawLineChart() {
  const ni_Canvas = document.querySelector('#ni_chartRecent');
  if (!ni_Canvas) return;
  const ni_Env = ni_AdminPrepareCanvas(ni_Canvas);
  if (!ni_Env) return;

  const ni_Ctx = ni_Env.ctx;
  const ni_Data = ni_AdminChartData.recent;

  if (!ni_Data.length) {
    ni_AdminDrawEmpty(ni_Ctx, ni_Env.w, ni_Env.h, '暂无发布记录');
    return;
  }

  const ni_Color = ni_AdminThemeColors();
  const ni_PadL = 40;
  const ni_PadR = 20;
  const ni_PadT = 20;
  const ni_PadB = 40;
  const ni_ChartW = ni_Env.w - ni_PadL - ni_PadR;
  const ni_ChartH = ni_Env.h - ni_PadT - ni_PadB;

  const ni_Max = Math.max.apply(null, ni_Data.map(function (ni_D) { return ni_D.value; })) || 1;
  /* 纵轴上限取不小于最大值的偶数，保证 4 等分刻度都是整数且不重复 */
  const ni_Top = Math.max(4, Math.ceil(ni_Max / 4) * 4);

  /* 网格与刻度 */
  ni_Ctx.font = '12px -apple-system, "Microsoft YaHei", sans-serif';
  ni_Ctx.textAlign = 'right';
  ni_Ctx.textBaseline = 'middle';
  for (let ni_Index = 0; ni_Index <= 4; ni_Index++) {
    const ni_Y = ni_PadT + (ni_ChartH / 4) * ni_Index;
    ni_Ctx.strokeStyle = ni_Color.line;
    ni_Ctx.beginPath();
    ni_Ctx.moveTo(ni_PadL, ni_Y + 0.5);
    ni_Ctx.lineTo(ni_PadL + ni_ChartW, ni_Y + 0.5);
    ni_Ctx.stroke();

    ni_Ctx.fillStyle = ni_Color.text;
    ni_Ctx.fillText(String(Math.round(ni_Top - (ni_Top / 4) * ni_Index)), ni_PadL - 10, ni_Y);
  }

  /* 点位坐标：单点时居中 */
  const ni_Points = ni_Data.map(function (ni_Item, ni_Index) {
    const ni_X = ni_Data.length === 1
      ? ni_PadL + ni_ChartW / 2
      : ni_PadL + (ni_ChartW / (ni_Data.length - 1)) * ni_Index;
    const ni_Y = ni_PadT + ni_ChartH - (ni_Item.value / ni_Top) * ni_ChartH;
    return { x: ni_X, y: ni_Y, name: ni_Item.name, value: ni_Item.value };
  });

  /* 面积填充 */
  const ni_Area = ni_Ctx.createLinearGradient(0, ni_PadT, 0, ni_PadT + ni_ChartH);
  ni_Area.addColorStop(0, 'rgba(123, 180, 232, 0.26)');
  ni_Area.addColorStop(1, 'rgba(123, 180, 232, 0.02)');

  ni_Ctx.beginPath();
  ni_Ctx.moveTo(ni_Points[0].x, ni_PadT + ni_ChartH);
  ni_Points.forEach(function (ni_P, ni_Index) {
    if (ni_Index === 0) {
      ni_Ctx.lineTo(ni_P.x, ni_P.y);
    } else {
      /* 用二次贝塞尔做平滑曲线 */
      const ni_Prev = ni_Points[ni_Index - 1];
      const ni_MidX = (ni_Prev.x + ni_P.x) / 2;
      ni_Ctx.bezierCurveTo(ni_MidX, ni_Prev.y, ni_MidX, ni_P.y, ni_P.x, ni_P.y);
    }
  });
  ni_Ctx.lineTo(ni_Points[ni_Points.length - 1].x, ni_PadT + ni_ChartH);
  ni_Ctx.closePath();
  ni_Ctx.fillStyle = ni_Area;
  ni_Ctx.fill();

  /* 折线 */
  ni_Ctx.beginPath();
  ni_Points.forEach(function (ni_P, ni_Index) {
    if (ni_Index === 0) {
      ni_Ctx.moveTo(ni_P.x, ni_P.y);
    } else {
      const ni_Prev = ni_Points[ni_Index - 1];
      const ni_MidX = (ni_Prev.x + ni_P.x) / 2;
      ni_Ctx.bezierCurveTo(ni_MidX, ni_Prev.y, ni_MidX, ni_P.y, ni_P.x, ni_P.y);
    }
  });
  ni_Ctx.strokeStyle = ni_Color.accent;
  ni_Ctx.lineWidth = 2.4;
  ni_Ctx.lineJoin = 'round';
  ni_Ctx.stroke();

  /* 数据点与标签 */
  const ni_LabelStep = ni_Env.w < 560 ? Math.max(1, Math.ceil(ni_Points.length / 4)) : 1;
  ni_Points.forEach(function (ni_P, ni_Index) {
    ni_Ctx.beginPath();
    ni_Ctx.arc(ni_P.x, ni_P.y, 3.5, 0, Math.PI * 2);
    ni_Ctx.fillStyle = '#ffffff';
    ni_Ctx.fill();
    ni_Ctx.lineWidth = 2;
    ni_Ctx.strokeStyle = ni_Color.accent;
    ni_Ctx.stroke();

    /* 数值：点多时隔一个标一次，避免重叠 */
    if (ni_Points.length <= 10 || ni_Index % 2 === 0) {
      ni_Ctx.fillStyle = ni_Color.text;
      ni_Ctx.textAlign = 'center';
      ni_Ctx.textBaseline = 'bottom';
      ni_Ctx.font = '12px -apple-system, "Microsoft YaHei", sans-serif';
      ni_Ctx.fillText(String(ni_P.value), ni_P.x, ni_P.y - 8);
    }

    /* 横轴日期：窄屏隔几个标一次，避免日期叠在一起 */
    if (ni_Index % ni_LabelStep === 0 || ni_Index === ni_Points.length - 1) {
      ni_Ctx.fillStyle = ni_Color.text;
      ni_Ctx.textAlign = 'center';
      ni_Ctx.textBaseline = 'top';
      ni_Ctx.fillText(String(ni_P.name), ni_P.x, ni_PadT + ni_ChartH + 12);
    }
  });
}

/* 图表空态文字 */
function ni_AdminDrawEmpty(ni_Ctx, ni_W, ni_H, ni_Text) {
  const ni_Color = ni_AdminThemeColors();
  ni_Ctx.fillStyle = ni_Color.text;
  ni_Ctx.font = '13px -apple-system, "Microsoft YaHei", sans-serif';
  ni_Ctx.textAlign = 'center';
  ni_Ctx.textBaseline = 'middle';
  ni_Ctx.fillText(ni_Text, ni_W / 2, ni_H / 2);
}

/* ================================================================
 * 五、列表加载
 * ================================================================ */
async function ni_AdminLoadList(ni_Entity) {
  const ni_State = ni_AdminState.lists[ni_Entity];
  if (!ni_State) return;

  const ni_Body = document.querySelector('#ni_' +
    (ni_Entity === 'podcasts' ? 'pod' : ni_Entity === 'episodes' ? 'ep' : 'user') + 'Body');

  if (ni_Body && !ni_State.list.length) {
    const ni_Colspan = ni_Entity === 'episodes' ? 8 : ni_Entity === 'users' ? 8 : 7;
    ni_Body.innerHTML = '<tr><td colspan="' + ni_Colspan + '"><div class="ni_loading">正在加载…</div></td></tr>';
  }

  try {
    const ni_Query = { page: ni_State.page, size: ni_State.size, kw: ni_State.kw };
    if (ni_Entity === 'episodes' && ni_State.status !== 'all') {
      ni_Query.status = ni_State.status;
    }

    const ni_Data = await ni_FetchAdminList(ni_Entity, ni_Query);
    ni_AdminSetApiState(false);

    ni_State.list = ni_Data.list || [];
    ni_State.total = ni_Data.total || 0;

    /* 页码越界时回退到最后一页重新请求 */
    const ni_TotalPages = Math.max(1, Math.ceil(ni_State.total / ni_State.size));
    if (ni_State.page > ni_TotalPages) {
      ni_State.page = ni_TotalPages;
      return ni_AdminLoadList(ni_Entity);
    }

    ni_AdminRenderTable(ni_Entity);
    ni_AdminRenderPagerFor(ni_Entity);
  } catch (ni_Error) {
    ni_AdminSetApiState(true);
    if (ni_Body) {
      const ni_Colspan = ni_Entity === 'episodes' ? 8 : ni_Entity === 'users' ? 8 : 7;
      ni_Body.innerHTML = '<tr><td colspan="' + ni_Colspan + '"><div class="ni_empty">' +
        ni_EscapeHtml('加载失败：' + ni_Error.message) + '</div></td></tr>';
    }
  }
}

/* 渲染分页 */
function ni_AdminRenderPagerFor(ni_Entity) {
  const ni_Map = { podcasts: 'ni_podPager', episodes: 'ni_epPager', users: 'ni_userPager' };
  const ni_El = document.querySelector('#' + ni_Map[ni_Entity]);
  ni_AdminRenderPager(ni_El, ni_AdminState.lists[ni_Entity], function () {
    ni_AdminLoadList(ni_Entity);
  });
}

/* ================================================================
 * 六、表格渲染
 * ================================================================ */
function ni_AdminRenderTable(ni_Entity) {
  if (ni_Entity === 'podcasts') return ni_AdminRenderPodTable();
  if (ni_Entity === 'episodes') return ni_AdminRenderEpTable();
  return ni_AdminRenderUserTable();
}

/* 播客表 */
function ni_AdminRenderPodTable() {
  const ni_State = ni_AdminState.lists.podcasts;
  const ni_Body = document.querySelector('#ni_podBody');
  const ni_TotalEl = document.querySelector('#ni_podTotal');
  if (ni_TotalEl) ni_TotalEl.textContent = '共 ' + ni_State.total + ' 条';

  if (!ni_Body) return;
  if (!ni_State.list.length) {
    ni_Body.innerHTML = ni_AdminEmptyRow(7, '没有找到匹配的播客');
    return;
  }

  ni_Body.innerHTML = ni_State.list.map(function (ni_Row) {
    return '<tr>' +
      '<td><img class="ni_admin_cell_cover" src="' + ni_EscapeHtml(ni_Row.cover || '../images/cover-01.svg') +
        '" alt="' + ni_EscapeHtml(ni_Row.name) + '"></td>' +
      '<td class="ni_admin_td_strong" title="' + ni_EscapeHtml(ni_Row.name) + '">' + ni_EscapeHtml(ni_Row.name) +
        '<span class="ni_admin_cell_sub">' + ni_EscapeHtml(ni_Row.id) + '</span></td>' +
      '<td>' + ni_EscapeHtml(ni_Row.host || '—') + '</td>' +
      '<td>' + ni_FormatCount(ni_Row.subscriberCount) + '</td>' +
      '<td>' + (ni_Row.episodeCount || 0) + '</td>' +
      '<td title="' + ni_EscapeHtml(ni_Row.updateFrequency || '') + '">' + ni_EscapeHtml(ni_Row.updateFrequency || '—') + '</td>' +
      '<td><div class="ni_admin_row_ops">' +
        '<button class="ni_admin_row_btn" type="button" data-ni_edit="podcasts" data-ni_id="' + ni_EscapeHtml(ni_Row.id) + '">编辑</button>' +
        '<button class="ni_admin_row_btn ni_admin_row_btn_danger" type="button" data-ni_del="podcasts" data-ni_id="' + ni_EscapeHtml(ni_Row.id) + '">删除</button>' +
      '</div></td>' +
      '</tr>';
  }).join('');
}

/* 单集表 */
function ni_AdminRenderEpTable() {
  const ni_State = ni_AdminState.lists.episodes;
  const ni_Body = document.querySelector('#ni_epBody');
  const ni_TotalEl = document.querySelector('#ni_epTotal');
  if (ni_TotalEl) ni_TotalEl.textContent = '共 ' + ni_State.total + ' 条';

  if (!ni_Body) return;
  if (!ni_State.list.length) {
    ni_Body.innerHTML = ni_AdminEmptyRow(8, '没有找到匹配的单集');
    return;
  }

  ni_Body.innerHTML = ni_State.list.map(function (ni_Row) {
    return '<tr>' +
      '<td><img class="ni_admin_cell_cover" src="' + ni_EscapeHtml(ni_Row.cover || '../images/cover-01.svg') +
        '" alt="封面"></td>' +
      '<td class="ni_admin_td_strong" title="' + ni_EscapeHtml(ni_Row.title) + '">' + ni_EscapeHtml(ni_Row.title) +
        '<span class="ni_admin_cell_sub">' + ni_EscapeHtml(ni_Row.id) + '</span></td>' +
      '<td title="' + ni_EscapeHtml(ni_Row.podcastName || '') + '">' + ni_EscapeHtml(ni_Row.podcastName || '—') + '</td>' +
      '<td>' + ni_FormatDuration(ni_Row.duration) + '</td>' +
      '<td>' + ni_FormatCount(ni_Row.playCount) + '</td>' +
      '<td>' + ni_AdminDate(ni_Row.publishTime) + '</td>' +
      '<td>' + ni_AdminStatusTag(ni_Row.status) + '</td>' +
      '<td><div class="ni_admin_row_ops">' +
        '<button class="ni_admin_row_btn" type="button" data-ni_edit="episodes" data-ni_id="' + ni_EscapeHtml(ni_Row.id) + '">编辑</button>' +
        '<button class="ni_admin_row_btn ni_admin_row_btn_danger" type="button" data-ni_del="episodes" data-ni_id="' + ni_EscapeHtml(ni_Row.id) + '">删除</button>' +
      '</div></td>' +
      '</tr>';
  }).join('');
}

/* 用户表 */
function ni_AdminRenderUserTable() {
  const ni_State = ni_AdminState.lists.users;
  const ni_Body = document.querySelector('#ni_userBody');
  const ni_TotalEl = document.querySelector('#ni_userTotal');
  if (ni_TotalEl) ni_TotalEl.textContent = '共 ' + ni_State.total + ' 条';

  if (!ni_Body) return;
  if (!ni_State.list.length) {
    ni_Body.innerHTML = ni_AdminEmptyRow(8, '没有找到匹配的用户');
    return;
  }

  const ni_MyId = ni_AdminState.me ? ni_AdminState.me.id : null;

  ni_Body.innerHTML = ni_State.list.map(function (ni_Row) {
    const ni_IsMe = ni_MyId !== null && Number(ni_Row.id) === Number(ni_MyId);
    const ni_RoleTag = '<span class="ni_admin_tag ' +
      (ni_Row.role === 'admin' ? 'ni_admin_tag_admin' : 'ni_admin_tag_user') + '">' +
      (ni_Row.role === 'admin' ? '管理员' : '普通用户') + '</span>';

    return '<tr>' +
      '<td><img class="ni_admin_cell_cover ni_admin_cell_round" src="' +
        ni_EscapeHtml(ni_Row.avatar || '../images/avatar-user.svg') + '" alt="头像"></td>' +
      '<td class="ni_admin_td_strong">' + ni_EscapeHtml(ni_Row.userId || '—') +
        (ni_IsMe ? '<span class="ni_admin_cell_sub">当前登录账号</span>' : '') + '</td>' +
      '<td>' + ni_EscapeHtml(ni_Row.nickname || '—') + '</td>' +
      '<td title="' + ni_EscapeHtml(ni_Row.email || '') + '">' + ni_EscapeHtml(ni_Row.email || '—') + '</td>' +
      '<td>' + ni_RoleTag + '</td>' +
      '<td>' + ni_FormatCount(ni_Row.listenCount) + '</td>' +
      '<td>' + ni_AdminDate(ni_Row.joinedTime) + '</td>' +
      '<td><div class="ni_admin_row_ops">' +
        '<button class="ni_admin_row_btn" type="button" data-ni_edit="users" data-ni_id="' + ni_EscapeHtml(ni_Row.id) + '">编辑</button>' +
        (ni_IsMe
          ? '<button class="ni_admin_row_btn" type="button" disabled title="不能删除当前登录账号">删除</button>'
          : '<button class="ni_admin_row_btn ni_admin_row_btn_danger" type="button" data-ni_del="users" data-ni_id="' + ni_EscapeHtml(ni_Row.id) + '">删除</button>') +
      '</div></td>' +
      '</tr>';
  }).join('');
}

/* ================================================================
 * 七、弹窗：新增 / 编辑
 * ================================================================ */

/* 根据实体配置生成表单 HTML */
function ni_AdminBuildForm(ni_Entity, ni_Mode, ni_Row) {
  const ni_Cfg = ni_ADMIN_ENTITIES[ni_Entity];
  const ni_FieldsEl = document.querySelector('#ni_modalFields');
  if (!ni_Cfg || !ni_FieldsEl) return;

  const ni_Html = ni_Cfg.form.map(function (ni_Field) {
    /* 仅新增时可填的字段（如用户名）在编辑时隐藏 */
    if (ni_Mode === 'edit' && ni_Field.only === 'create') return '';

    const ni_Value = ni_Row && ni_Row[ni_Field.key] !== undefined && ni_Row[ni_Field.key] !== null
      ? ni_Row[ni_Field.key]
      : '';
    const ni_Required = ni_Field.required ? ' <i>*</i>' : '';
    const ni_Full = ni_Field.full ? ' ni_admin_field_full' : '';

    let ni_Control = '';

    if (ni_Field.type === 'textarea') {
      /* 章节接口返回数组，编辑时转成带缩进的 JSON 文本 */
      const ni_Text = ni_Field.key === 'chapters' && ni_Value && typeof ni_Value === 'object'
        ? JSON.stringify(ni_Value, null, 2)
        : ni_Value;
      ni_Control = '<textarea name="' + ni_Field.key + '" placeholder="' +
        ni_EscapeHtml(ni_Field.placeholder || '') + '">' + ni_EscapeHtml(ni_Text) + '</textarea>';
    } else if (ni_Field.type === 'select') {
      const ni_Options = ni_Field.key === 'podcastId'
        ? ni_AdminState.podcastOptions
        : (ni_Field.options || []);
      ni_Control = '<select name="' + ni_Field.key + '">' +
        ni_Options.map(function (ni_Opt) {
          const ni_Selected = String(ni_Opt.value) === String(ni_Value) ? ' selected' : '';
          return '<option value="' + ni_EscapeHtml(ni_Opt.value) + '"' + ni_Selected + '>' +
            ni_EscapeHtml(ni_Opt.text) + '</option>';
        }).join('') + '</select>';
    } else if (ni_Field.type === 'datetime-local') {
      /* 后端返回 2026-09-28T08:30:00，datetime-local 需要截到分钟 */
      const ni_Dt = ni_Value ? String(ni_Value).replace(' ', 'T').slice(0, 16) : '';
      ni_Control = '<input type="datetime-local" name="' + ni_Field.key + '" value="' + ni_EscapeHtml(ni_Dt) + '">';
    } else if (ni_Field.type === 'number') {
      ni_Control = '<input type="number" name="' + ni_Field.key + '" min="0" value="' +
        ni_EscapeHtml(ni_Value) + '" placeholder="' + ni_EscapeHtml(ni_Field.placeholder || '') + '">';
    } else if (ni_Field.type === 'password') {
      ni_Control = '<input type="password" name="' + ni_Field.key + '" value="" placeholder="' +
        ni_EscapeHtml(ni_Field.placeholder || '') + '" autocomplete="new-password">';
    } else {
      ni_Control = '<input type="text" name="' + ni_Field.key + '" value="' + ni_EscapeHtml(ni_Value) +
        '" placeholder="' + ni_EscapeHtml(ni_Field.placeholder || '') + '">';
    }

    return '<label class="ni_admin_field' + ni_Full + '">' +
      '<span class="ni_admin_field_label">' + ni_EscapeHtml(ni_Field.label) + ni_Required + '</span>' +
      ni_Control +
      '</label>';
  }).join('');

  ni_FieldsEl.innerHTML = ni_Html;
}

/* 打开弹窗 */
function ni_AdminOpenModal(ni_Entity, ni_Mode, ni_Row) {
  const ni_Cfg = ni_ADMIN_ENTITIES[ni_Entity];
  if (!ni_Cfg) return;

  ni_AdminState.modal = { entity: ni_Entity, mode: ni_Mode, row: ni_Row || null };

  const ni_TitleEl = document.querySelector('#ni_modalTitle');
  if (ni_TitleEl) {
    ni_TitleEl.textContent = (ni_Mode === 'create' ? '新增' : '编辑') + ni_Cfg.label;
  }

  const ni_ErrorEl = document.querySelector('#ni_modalError');
  if (ni_ErrorEl) {
    ni_ErrorEl.textContent = '';
    ni_ErrorEl.classList.remove('ni_admin_form_error_show');
  }

  ni_AdminBuildForm(ni_Entity, ni_Mode, ni_Row);

  const ni_Modal = document.querySelector('#ni_adminModal');
  if (ni_Modal) ni_Modal.classList.add('ni_admin_modal_show');

  /* 聚焦第一个可编辑输入框 */
  setTimeout(function () {
    const ni_First = document.querySelector('#ni_modalFields input, #ni_modalFields textarea, #ni_modalFields select');
    if (ni_First) ni_First.focus();
  }, 60);
}

/* 关闭弹窗 */
function ni_AdminCloseModals() {
  document.querySelectorAll('.ni_admin_modal').forEach(function (ni_Modal) {
    ni_Modal.classList.remove('ni_admin_modal_show');
  });
  ni_AdminState.deleting = { entity: '', row: null };
}

/* 收集表单数据 */
function ni_AdminCollectForm(ni_Entity) {
  const ni_Cfg = ni_ADMIN_ENTITIES[ni_Entity];
  const ni_FieldsEl = document.querySelector('#ni_modalFields');
  if (!ni_Cfg || !ni_FieldsEl) return {};

  const ni_Payload = {};

  ni_Cfg.form.forEach(function (ni_Field) {
    const ni_Input = ni_FieldsEl.querySelector('[name="' + ni_Field.key + '"]');
    if (!ni_Input) return;

    let ni_Value = ni_Input.value;
    if (ni_Field.type === 'number') {
      ni_Value = ni_Value === '' ? 0 : Number(ni_Value);
    } else if (ni_Field.key === 'publishTime') {
      /* datetime-local 的值是 2026-09-28T08:30，补上秒 */
      ni_Value = ni_Value ? ni_Value.replace('T', ' ') + ':00' : '';
    } else {
      ni_Value = String(ni_Value).trim();
    }
    ni_Payload[ni_Field.key] = ni_Value;
  });

  return ni_Payload;
}

/* 前端必填校验，返回错误文案 */
function ni_AdminValidateForm(ni_Entity, ni_Payload) {
  const ni_Cfg = ni_ADMIN_ENTITIES[ni_Entity];

  for (let ni_Index = 0; ni_Index < ni_Cfg.form.length; ni_Index++) {
    const ni_Field = ni_Cfg.form[ni_Index];
    if (!ni_Field.required) continue;
    if (ni_Field.only === 'create' && ni_AdminState.modal.mode === 'edit') continue;

    const ni_Value = ni_Payload[ni_Field.key];
    if (ni_Value === '' || ni_Value === null || ni_Value === undefined) {
      return '请填写「' + ni_Field.label + '」';
    }
  }

  /* 用户名规则与登录 / 注册保持一致 */
  if (ni_Entity === 'users') {
    if (ni_AdminState.modal.mode === 'create') {
      if (!/^[A-Za-z0-9_]{4,20}$/.test(ni_Payload.username || '')) {
        return '用户名须为 4-20 位字母、数字或下划线';
      }
    }
    if (ni_Payload.password && (ni_Payload.password.length < 6 || ni_Payload.password.length > 32)) {
      return '密码长度须为 6-32 位';
    }
    if (ni_Payload.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(ni_Payload.email)) {
      return '邮箱格式不正确';
    }
  }

  if (ni_Entity === 'episodes' && ni_Payload.duration < 0) {
    return '时长不能为负数';
  }

  if (ni_Entity === 'episodes' && ni_Payload.chapters) {
    try {
      if (!Array.isArray(JSON.parse(ni_Payload.chapters))) {
        return '章节必须是合法的 JSON 数组';
      }
    } catch (ni_e) {
      return '章节必须是合法的 JSON 数组';
    }
  }

  return '';
}

/* 提交保存 */
async function ni_AdminSubmitForm(ni_Event) {
  ni_Event.preventDefault();
  if (ni_AdminState.modal.saving) return;

  const ni_Entity = ni_AdminState.modal.entity;
  const ni_Mode = ni_AdminState.modal.mode;
  const ni_Row = ni_AdminState.modal.row;

  const ni_Payload = ni_AdminCollectForm(ni_Entity);

  const ni_Msg = ni_AdminValidateForm(ni_Entity, ni_Payload);
  if (ni_Msg) {
    const ni_ErrorEl = document.querySelector('#ni_modalError');
    if (ni_ErrorEl) {
      ni_ErrorEl.textContent = ni_Msg;
      ni_ErrorEl.classList.add('ni_admin_form_error_show');
    }
    return;
  }

  const ni_Btn = document.querySelector('#ni_modalSubmit');
  ni_AdminState.modal.saving = true;
  if (ni_Btn) {
    ni_Btn.disabled = true;
    ni_Btn.textContent = '保存中…';
  }

  try {
    if (ni_Mode === 'create') {
      /* 用户新增时若未填密码，后端会用默认值；这里显式给一个更友好的默认 */
      if (ni_Entity === 'users' && !ni_Payload.password) ni_Payload.password = '123456';

      /* 单集新增时补齐封面色与主播，交给后端从播客表反查 */
      await ni_AdminCreate(ni_Entity, ni_Payload);
      ni_ShowToast('新增成功');
    } else {
      /* 用户编辑时密码留空表示不修改 */
      if (ni_Entity === 'users' && !ni_Payload.password) delete ni_Payload.password;

      const ni_Id = ni_Entity === 'users' ? ni_Row.id : ni_Row.id;
      await ni_AdminUpdate(ni_Entity, ni_Id, ni_Payload);
      ni_ShowToast('保存成功');
    }

    ni_AdminCloseModals();
    ni_ClearApiCache();

    /* 数据变了：仪表盘与列表都要刷新 */
    ni_AdminState.dashLoaded = false;
    ni_AdminLoadList(ni_Entity);
    if (ni_AdminState.panel === 'dash') ni_AdminLoadDashboard();
    else if (ni_Entity === 'episodes') {
      /* 单集变化会影响统计与播客下拉，后台静默刷新仪表盘 */
      ni_AdminLoadDashboard();
    }
  } catch (ni_Error) {
    const ni_ErrorEl = document.querySelector('#ni_modalError');
    if (ni_ErrorEl) {
      ni_ErrorEl.textContent = ni_Error.message || '保存失败';
      ni_ErrorEl.classList.add('ni_admin_form_error_show');
    }
  } finally {
    ni_AdminState.modal.saving = false;
    if (ni_Btn) {
      ni_Btn.disabled = false;
      ni_Btn.textContent = '保存';
    }
  }
}

/* ================================================================
 * 八、删除
 * ================================================================ */
function ni_AdminAskDelete(ni_Entity, ni_Id) {
  /* 知识库单独一个状态对象，不走 lists 里的实体配置 */
  if (ni_Entity === 'kb') {
    const ni_Doc = ni_AdminState.kb.list.find(function (ni_Item) {
      return String(ni_Item.id) === String(ni_Id);
    });
    if (!ni_Doc) return;

    ni_AdminState.deleting = { entity: 'kb', row: ni_Doc };
    const ni_KbTextEl = document.querySelector('#ni_deleteText');
    if (ni_KbTextEl) {
      ni_KbTextEl.innerHTML = '确认删除知识库文档 <b>' + ni_EscapeHtml(ni_Doc.docName) + '</b> 吗？<br>' +
        '该文档的 ' + (ni_Doc.chunkCount || 0) + ' 个切片会一并删除（表 <code>ni_kb_doc</code> / <code>ni_kb_chunk</code>），不可恢复。';
    }
    const ni_KbModal = document.querySelector('#ni_deleteModal');
    if (ni_KbModal) ni_KbModal.classList.add('ni_admin_modal_show');
    return;
  }

  const ni_State = ni_AdminState.lists[ni_Entity];
  const ni_Row = ni_State ? ni_State.list.find(function (ni_Item) {
    return String(ni_Item.id) === String(ni_Id);
  }) : null;

  if (!ni_Row) return;

  ni_AdminState.deleting = { entity: ni_Entity, row: ni_Row };

  const ni_TextEl = document.querySelector('#ni_deleteText');
  if (ni_TextEl) {
    const ni_Label = ni_ADMIN_ENTITIES[ni_Entity].label;
    const ni_Name = ni_Row.name || ni_Row.title || ni_Row.nickname || ni_Row.id;
    ni_TextEl.innerHTML = '确认删除' + ni_Label + ' <b>' + ni_EscapeHtml(ni_Name) + '</b> 吗？<br>' +
      '该操作会直接从数据库表 <code>' + ni_ADMIN_ENTITIES[ni_Entity].table + '</code> 中移除记录，不可恢复。';
  }

  const ni_Modal = document.querySelector('#ni_deleteModal');
  if (ni_Modal) ni_Modal.classList.add('ni_admin_modal_show');
}

async function ni_AdminConfirmDelete() {
  const ni_Target = ni_AdminState.deleting;
  if (!ni_Target.row || !ni_Target.entity) return;

  const ni_Btn = document.querySelector('#ni_deleteConfirm');
  if (ni_Btn) {
    ni_Btn.disabled = true;
    ni_Btn.textContent = '删除中…';
  }

  try {
    if (ni_Target.entity === 'kb') {
      await ni_KbDeleteDoc(ni_Target.row.id);
      ni_ShowToast('已删除知识库文档');
      ni_AdminCloseModals();
      ni_AdminState.kb.list = [];
      ni_KbLoadList();
      ni_KbLoadHealth();
      const ni_ChunkWrap = document.querySelector('#ni_kbChunks');
      if (ni_ChunkWrap) ni_ChunkWrap.hidden = true;
      return;
    }

    await ni_AdminDelete(ni_Target.entity, ni_Target.row.id);
    ni_ShowToast('已删除');
    ni_AdminCloseModals();
    ni_ClearApiCache();

    ni_AdminState.dashLoaded = false;
    ni_AdminLoadList(ni_Target.entity);
    ni_AdminLoadDashboard();
  } catch (ni_Error) {
    ni_ShowToast('删除失败：' + ni_Error.message);
  } finally {
    if (ni_Btn) {
      ni_Btn.disabled = false;
      ni_Btn.textContent = '确认删除';
    }
  }
}

/* ================================================================
 * 八点五、知识库管理（LLM 实验 · RAG）
 * ================================================================ */

/* 文件大小格式化 */
function ni_KbFormatSize(ni_Bytes) {
  const ni_Num = Number(ni_Bytes) || 0;
  if (ni_Num >= 1024 * 1024) return (ni_Num / 1024 / 1024).toFixed(1) + ' MB';
  return Math.max(1, Math.round(ni_Num / 1024)) + ' KB';
}

/* 读取知识库健康状态：大模型是否就绪、文档 / 切片数量 */
async function ni_KbLoadHealth() {
  const ni_El = document.querySelector('#ni_kbState');
  if (!ni_El) return;

  try {
    const ni_Data = await ni_AiHealth();
    const ni_Llm = ni_Data.llmReady ? '大模型已连接' : '未配置 LLM_API_KEY（问答会降级为检索原文）';
    ni_El.textContent = ni_Llm + '　·　文档 ' + ni_Data.docCount + ' 篇　·　切片 ' +
      ni_Data.chunkCount + ' 段　·　已向量化 ' + ni_Data.vectorCount + ' 段';
    ni_El.classList.toggle('ni_admin_kb_tip_warn', !ni_Data.llmReady);
  } catch (ni_Error) {
    ni_El.textContent = '知识库状态读取失败：' + ni_Error.message;
    ni_El.classList.add('ni_admin_kb_tip_warn');
  }
}

/* 列表加载 */
async function ni_KbLoadList() {
  const ni_State = ni_AdminState.kb;
  const ni_Body = document.querySelector('#ni_kbBody');
  if (!ni_Body) return;

  if (!ni_State.list.length) {
    ni_Body.innerHTML = '<tr><td colspan="7"><div class="ni_loading">正在加载…</div></td></tr>';
  }

  try {
    const ni_Data = await ni_KbFetchDocs({ page: ni_State.page, size: ni_State.size, kw: ni_State.kw });
    ni_State.list = ni_Data.list || [];
    ni_State.total = ni_Data.total || 0;

    const ni_TotalPages = Math.max(1, Math.ceil(ni_State.total / ni_State.size));
    if (ni_State.page > ni_TotalPages) {
      ni_State.page = ni_TotalPages;
      return ni_KbLoadList();
    }

    ni_KbRenderTable();
    ni_AdminRenderPager(document.querySelector('#ni_kbPager'), ni_State, ni_KbLoadList);
  } catch (ni_Error) {
    ni_Body.innerHTML = '<tr><td colspan="7"><div class="ni_empty">' +
      ni_EscapeHtml('加载失败：' + ni_Error.message) + '</div></td></tr>';
  }
}

/* 表格渲染 */
function ni_KbRenderTable() {
  const ni_State = ni_AdminState.kb;
  const ni_Body = document.querySelector('#ni_kbBody');
  const ni_TotalEl = document.querySelector('#ni_kbTotal');
  if (ni_TotalEl) ni_TotalEl.textContent = '共 ' + ni_State.total + ' 条';
  if (!ni_Body) return;

  if (!ni_State.list.length) {
    ni_Body.innerHTML = ni_AdminEmptyRow(7, '知识库还没有文件，点击右上角「上传文档」添加');
    return;
  }

  ni_Body.innerHTML = ni_State.list.map(function (ni_Row) {
    return '<tr>' +
      '<td class="ni_admin_td_strong" title="' + ni_EscapeHtml(ni_Row.docName) + '">' +
        ni_EscapeHtml(ni_Row.docName) +
        '<span class="ni_admin_cell_sub">#' + ni_Row.id + ' · ' + (ni_Row.charCount || 0) + ' 字</span></td>' +
      '<td><span class="ni_admin_tag ni_admin_tag_type">' + ni_EscapeHtml(String(ni_Row.fileType).toUpperCase()) + '</span></td>' +
      '<td>' + ni_KbFormatSize(ni_Row.fileSize) + '</td>' +
      '<td>' + (ni_Row.chunkCount || 0) + '</td>' +
      '<td>' + ni_EscapeHtml(ni_Row.uploader || '—') + '</td>' +
      '<td>' + ni_AdminDateTime(ni_Row.createdAt) + '</td>' +
      '<td><div class="ni_admin_row_ops">' +
        '<button class="ni_admin_row_btn" type="button" data-ni_kb-chunks="' + ni_Row.id + '">查看切片</button>' +
        '<button class="ni_admin_row_btn ni_admin_row_btn_danger" type="button" data-ni_del="kb" data-ni_id="' + ni_Row.id + '">删除</button>' +
      '</div></td>' +
      '</tr>';
  }).join('');
}

/* 上传文件：前端先做一次扩展名与大小校验，再交给后端解析 */
async function ni_KbHandleFile(ni_File) {
  if (!ni_File || ni_AdminState.kb.uploading) return;

  const ni_Name = String(ni_File.name || '');
  const ni_Lower = ni_Name.toLowerCase();
  if (!ni_Lower.endsWith('.txt') && !ni_Lower.endsWith('.pdf')) {
    ni_ShowToast('仅支持 TXT 或 PDF 文件');
    return;
  }
  if (ni_File.size > 10 * 1024 * 1024) {
    ni_ShowToast('文件超过 10MB 上限');
    return;
  }

  ni_AdminState.kb.uploading = true;
  const ni_Label = document.querySelector('.ni_admin_btn_upload');
  if (ni_Label) ni_Label.classList.add('ni_admin_btn_loading');
  ni_ShowToast('正在上传并解析「' + ni_Name + '」，PDF 较大时请稍候');

  try {
    const ni_Data = await ni_KbUploadDoc(ni_File);
    ni_ShowToast('上传成功：' + ni_Data.chunkCount + ' 个切片' +
      (ni_Data.vectorized ? '，已向量化' : '（未配置 Key，未向量化）'));
    ni_AdminState.kb.page = 1;
    ni_AdminState.kb.list = [];
    await ni_KbLoadList();
    ni_KbLoadHealth();
  } catch (ni_Error) {
    ni_ShowToast('上传失败：' + ni_Error.message);
  } finally {
    ni_AdminState.kb.uploading = false;
    if (ni_Label) ni_Label.classList.remove('ni_admin_btn_loading');
    const ni_Input = document.querySelector('#ni_kbFile');
    if (ni_Input) ni_Input.value = '';
  }
}

/* 查看某个文档的切片 */
async function ni_KbShowChunks(ni_DocId) {
  const ni_Wrap = document.querySelector('#ni_kbChunks');
  const ni_Title = document.querySelector('#ni_kbChunksTitle');
  const ni_List = document.querySelector('#ni_kbChunksList');
  if (!ni_Wrap || !ni_List) return;

  ni_Wrap.hidden = false;
  ni_Title.textContent = '切片预览（加载中…）';
  ni_List.innerHTML = '<div class="ni_loading">正在读取切片…</div>';

  try {
    const ni_Data = await ni_KbFetchChunks(ni_DocId);
    ni_Title.textContent = '切片预览 · ' + ni_Data.docName + '（共 ' + ni_Data.chunks.length + ' 段）';

    if (!ni_Data.chunks.length) {
      ni_List.innerHTML = '<div class="ni_empty">该文档没有切片</div>';
      return;
    }

    ni_List.innerHTML = ni_Data.chunks.map(function (ni_Chunk) {
      return '<div class="ni_admin_kb_chunk">' +
        '<div class="ni_admin_kb_chunk_head">' +
          '<span>片段 #' + (Number(ni_Chunk.index) + 1) + '</span>' +
          '<span class="ni_admin_kb_chunk_flag' + (ni_Chunk.hasEmbedding ? ' ni_admin_kb_chunk_flag_ok' : '') + '">' +
            (ni_Chunk.hasEmbedding ? '已向量化' : '无向量') +
          '</span>' +
        '</div>' +
        '<p class="ni_admin_kb_chunk_text">' + ni_EscapeHtml(ni_Chunk.content) + '</p>' +
        '</div>';
    }).join('');
  } catch (ni_Error) {
    ni_Title.textContent = '切片预览';
    ni_List.innerHTML = '<div class="ni_empty">读取失败：' + ni_EscapeHtml(ni_Error.message) + '</div>';
  }
}

/* ================================================================
 * 九、事件绑定
 * ================================================================ */
function ni_AdminInitEvents() {
  /* 左侧菜单 */
  document.querySelectorAll('.ni_admin_menu_item').forEach(function (ni_Item) {
    ni_Item.addEventListener('click', function () {
      ni_AdminSwitchPanel(ni_Item.getAttribute('data-ni_panel'));
    });
  });

  /* 仪表盘刷新 */
  const ni_Refresh = document.querySelector('#ni_dashRefresh');
  if (ni_Refresh) {
    ni_Refresh.addEventListener('click', function () {
      ni_AdminLoadDashboard();
      ni_ShowToast('已重新请求统计数据');
    });
  }

  /* 新增按钮 */
  document.querySelectorAll('[data-ni_create]').forEach(function (ni_Btn) {
    ni_Btn.addEventListener('click', function () {
      ni_AdminOpenModal(ni_Btn.getAttribute('data-ni_create'), 'create', null);
    });
  });

  /* 表格内的编辑 / 删除（事件委托） */
  document.querySelector('#ni_adminMain').addEventListener('click', function (ni_Event) {
    const ni_EditBtn = ni_Event.target.closest('[data-ni_edit]');
    if (ni_EditBtn) {
      const ni_Entity = ni_EditBtn.getAttribute('data-ni_edit');
      const ni_Id = ni_EditBtn.getAttribute('data-ni_id');
      const ni_Row = ni_AdminState.lists[ni_Entity].list.find(function (ni_Item) {
        return String(ni_Item.id) === String(ni_Id);
      });
      if (ni_Row) ni_AdminOpenModal(ni_Entity, 'edit', ni_Row);
      return;
    }

    const ni_KbChunkBtn = ni_Event.target.closest('[data-ni_kb-chunks]');
    if (ni_KbChunkBtn) {
      ni_KbShowChunks(ni_KbChunkBtn.getAttribute('data-ni_kb-chunks'));
      return;
    }

    const ni_DelBtn = ni_Event.target.closest('[data-ni_del]');
    if (ni_DelBtn && !ni_DelBtn.disabled) {
      ni_AdminAskDelete(ni_DelBtn.getAttribute('data-ni_del'), ni_DelBtn.getAttribute('data-ni_id'));
    }
  });

  /* 搜索框：回车 + 输入防抖 */
  const ni_BindSearch = function (ni_InputId, ni_Entity) {
    const ni_Input = document.querySelector('#' + ni_InputId);
    if (!ni_Input) return;

    const ni_DoSearch = function () {
      const ni_State = ni_AdminState.lists[ni_Entity];
      const ni_Kw = ni_Input.value.trim();
      if (ni_Kw === ni_State.kw) return;
      ni_State.kw = ni_Kw;
      ni_State.page = 1;
      ni_AdminLoadList(ni_Entity);
    };

    ni_Input.addEventListener('keydown', function (ni_Event) {
      if (ni_Event.key === 'Enter') {
        ni_Event.preventDefault();
        ni_DoSearch();
      }
    });

    /* 清空输入时自动恢复全量列表 */
    ni_Input.addEventListener('input', ni_Debounce(function () {
      if (ni_Input.value.trim() === '') ni_DoSearch();
    }, 500));
  };

  ni_BindSearch('ni_podKw', 'podcasts');
  ni_BindSearch('ni_epKw', 'episodes');
  ni_BindSearch('ni_userKw', 'users');

  /* ---------------- 知识库：搜索 / 上传 / 切片预览 ---------------- */
  const ni_KbKw = document.querySelector('#ni_kbKw');
  if (ni_KbKw) {
    const ni_KbDoSearch = function () {
      const ni_Kw = ni_KbKw.value.trim();
      if (ni_Kw === ni_AdminState.kb.kw) return;
      ni_AdminState.kb.kw = ni_Kw;
      ni_AdminState.kb.page = 1;
      ni_KbLoadList();
    };

    ni_KbKw.addEventListener('keydown', function (ni_Event) {
      if (ni_Event.key === 'Enter') {
        ni_Event.preventDefault();
        ni_KbDoSearch();
      }
    });

    ni_KbKw.addEventListener('input', ni_Debounce(function () {
      if (ni_KbKw.value.trim() === '') ni_KbDoSearch();
    }, 500));
  }

  const ni_KbFile = document.querySelector('#ni_kbFile');
  if (ni_KbFile) {
    ni_KbFile.addEventListener('change', function () {
      const ni_File = ni_KbFile.files && ni_KbFile.files[0];
      if (ni_File) ni_KbHandleFile(ni_File);
    });
  }

  const ni_KbChunksClose = document.querySelector('#ni_kbChunksClose');
  if (ni_KbChunksClose) {
    ni_KbChunksClose.addEventListener('click', function () {
      const ni_Wrap = document.querySelector('#ni_kbChunks');
      if (ni_Wrap) ni_Wrap.hidden = true;
    });
  }

  /* 单集状态筛选 */
  document.querySelectorAll('#ni_epStatusChips [data-ni_status]').forEach(function (ni_Chip) {
    ni_Chip.addEventListener('click', function () {
      document.querySelectorAll('#ni_epStatusChips [data-ni_status]').forEach(function (ni_C) {
        ni_C.classList.remove('ni_admin_chip_active');
      });
      ni_Chip.classList.add('ni_admin_chip_active');

      const ni_State = ni_AdminState.lists.episodes;
      ni_State.status = ni_Chip.getAttribute('data-ni_status');
      ni_State.page = 1;
      ni_AdminLoadList('episodes');
    });
  });

  /* 弹窗关闭 */
  document.querySelectorAll('[data-ni_close]').forEach(function (ni_El) {
    ni_El.addEventListener('click', ni_AdminCloseModals);
  });

  /* ESC 关闭弹窗 */
  document.addEventListener('keydown', function (ni_Event) {
    if (ni_Event.key === 'Escape') ni_AdminCloseModals();
  });

  /* 弹窗表单提交 */
  const ni_Form = document.querySelector('#ni_modalForm');
  if (ni_Form) ni_Form.addEventListener('submit', ni_AdminSubmitForm);

  /* 删除确认 */
  const ni_DelConfirm = document.querySelector('#ni_deleteConfirm');
  if (ni_DelConfirm) ni_DelConfirm.addEventListener('click', ni_AdminConfirmDelete);

  /* 窗口尺寸变化后重绘图表（防抖 200ms） */
  window.addEventListener('resize', ni_Debounce(function () {
    if (ni_AdminState.panel === 'dash') ni_AdminRedrawCharts();
  }, 200));
}

/* ================================================================
 * 十、页面初始化
 * ================================================================ */
async function ni_InitAdmin() {
  /* 登录拦截必须放在最前面 */
  if (!ni_AdminGuard()) return;

  /* 当前登录用户（用于「不能删除自己」的判断） */
  ni_AdminState.me = ni_GetUser();

  ni_AdminInitEvents();

  /* 提前准备播客下拉选项，供新增单集使用 */
  try {
    const ni_PodData = await ni_FetchPodcasts({ page: 1, size: 100 });
    ni_AdminState.podcastOptions = (ni_PodData.list || []).map(function (ni_Pod) {
      return { value: ni_Pod.id, text: ni_Pod.name };
    });
  } catch (ni_e) {
    ni_AdminState.podcastOptions = [];
  }

  /* 恢复上次停留的面板 */
  let ni_StartPanel = 'dash';
  try {
    ni_StartPanel = sessionStorage.getItem('ni_admin_panel') || 'dash';
  } catch (ni_e) {
    ni_StartPanel = 'dash';
  }
  if (!document.querySelector('[data-ni_panel="' + ni_StartPanel + '"]')) ni_StartPanel = 'dash';

  ni_AdminSwitchPanel(ni_StartPanel);

  /* 仪表盘渲染后浏览器字体可能尚未就绪，延迟重绘一次防文字错位 */
  setTimeout(function () {
    if (ni_AdminState.panel === 'dash') ni_AdminRedrawCharts();
  }, 320);
}

document.addEventListener('DOMContentLoaded', ni_InitAdmin);
