/* ================================================================
 * player.js —— 全屏播放器页逻辑
 * 项目：小宇宙 App 模仿（网页设计与开发三级项目）
 * 作者：倪紫微    学号：24002120421
 * 本次修改：2026-12-09 | 大模型：Kimi-K3.1-Pro
 * 创建时间：2026-10-11 16:20
 * 最后修改：2026-12-04 14:40（按 ?id= 直接查单集详情，图文严格对应；切换后同步播放条）
 *
 * 功能：
 *   1. 按 ?id= 查该单集详情，标题 / 封面 / 简介 / 章节同源，查不到明确提示；
 *   2. 波形进度条（点击 / 拖拽 / 键盘）与 ±15s、±30s 快进快退；
 *   3. 播放 / 暂停、三种循环方式、播放倍速（持久化到 localStorage）；
 *   4. 收藏（星标）、点赞、分享、订阅栏目；
 *   5. 底部「播放列表」抽屉，可直接切换单集（切换后写回播放状态，列表页播放条同步）。
 * ================================================================ */

/* 循环方式 */
const ni_PLAY_MODE_LIST = [
  { key: 'list', text: '列表循环' },
  { key: 'single', text: '单曲循环' },
  { key: 'shuffle', text: '随机播放' }
];

/* 倍速选项 */
const ni_PLAY_SPEED_LIST = [0.75, 1, 1.25, 1.5, 2];

const ni_PlayerState = {
  episodes: [],
  currentIndex: 0,
  episode: null,
  duration: 0,
  currentTime: 0,
  playing: false,
  timer: null,
  isDragging: false,
  mode: 'list',
  speed: 1,
  liked: false,
  starred: false,
  /* 计时基准：anchorTime 是基准点进度，anchorAt 是那一刻的时间戳 */
  anchorTime: 0,
  anchorAt: 0
};

/* ----------------------------------------------------------------
 * 一、工具
 * ---------------------------------------------------------------- */

/* 宝丽来底部的意大利体签名：纯英文栏目名转大写，中文原样 */
function ni_PlCaptionOf(ni_Episode) {
  const ni_Name = String(ni_Episode.podcastName || '').trim();
  if (!ni_Name) return 'PODCAST';
  return /^[\x00-\x7F\s]+$/.test(ni_Name) ? ni_Name.toUpperCase() : ni_Name;
}

/* 由单集 id 生成稳定的伪随机序列，保证同一集每次波形一致 */
function ni_PlSeedOf(ni_Text) {
  let ni_Seed = 2166136261;
  const ni_Str = String(ni_Text || 'ni');
  for (let ni_I = 0; ni_I < ni_Str.length; ni_I++) {
    ni_Seed ^= ni_Str.charCodeAt(ni_I);
    ni_Seed = Math.imul(ni_Seed, 16777619);
  }
  return ni_Seed >>> 0;
}

function ni_PlRandomFactory(ni_Seed) {
  let ni_Cur = ni_Seed || 1;
  return function () {
    ni_Cur = (Math.imul(ni_Cur, 1664525) + 1013904223) >>> 0;
    return ni_Cur / 4294967296;
  };
}

/* ----------------------------------------------------------------
 * 二、渲染当前单集
 * ---------------------------------------------------------------- */
function ni_PlayerRenderEpisode() {
  const ni_Ep = ni_PlayerState.episode;
  if (!ni_Ep) return;

  const ni_Cover = ni_Ep.cover || '../images/cover-01.svg';
  const ni_Caption = ni_PlCaptionOf(ni_Ep);

  /* 封面与背景 */
  const ni_Art = document.querySelector('#ni_plCover');
  if (ni_Art) {
    ni_Art.src = ni_Cover;
    ni_Art.alt = ni_Ep.title || '单集封面';
  }

  const ni_Bg = document.querySelector('#ni_plBgImg');
  if (ni_Bg) ni_Bg.src = ni_Cover;

  /* 宝丽来签名 + 右下角缩略图
   * 缩略图与栏目名都指向「该栏目最新一集」：栏目详情页已移除，
   * 点节目一律进播放器，由 common.js 的 niOpenPodcast() 解析最新单集。 */
  const ni_CaptionEl = document.querySelector('#ni_plCaption');
  if (ni_CaptionEl) ni_CaptionEl.textContent = ni_Caption;

  const ni_Thumb = document.querySelector('#ni_plThumb');
  if (ni_Thumb) {
    ni_Thumb.href = '#';
    ni_Thumb.setAttribute('data-ni_open-pod', ni_Ep.podcastId || '');
  }
  const ni_ThumbImg = document.querySelector('#ni_plThumbImg');
  if (ni_ThumbImg) ni_ThumbImg.src = ni_Ep.podcastCover || ni_Cover;
  const ni_ThumbLabel = document.querySelector('#ni_plThumbLabel');
  if (ni_ThumbLabel) ni_ThumbLabel.textContent = ni_Caption;

  /* 标题 */
  const ni_Title = document.querySelector('#ni_plTitle');
  if (ni_Title) ni_Title.textContent = ni_Ep.title || '未命名单集';

  /* 栏目名：同样指向该栏目最新一集（不再有栏目详情页） */
  const ni_Pod = document.querySelector('#ni_plPod');
  if (ni_Pod) {
    ni_Pod.textContent = ni_Ep.podcastName || '未知栏目';
    ni_Pod.href = '#';
    ni_Pod.setAttribute('data-ni_open-pod', ni_Ep.podcastId || '');
  }

  /* 详情入口：改为在本页弹出简介抽屉（原 episode.html 已删除） */
  const ni_Info = document.querySelector('#ni_plInfoBtn');
  if (ni_Info) ni_Info.setAttribute('aria-label', '查看单集简介：' + (ni_Ep.title || ''));

  /* 在听人数：用播放量估算一个合理的「正在听」数字 */
  const ni_Live = document.querySelector('#ni_plLiveText');
  if (ni_Live) {
    const ni_LiveNum = Math.max(1, Math.round((Number(ni_Ep.playCount) || 0) / 700));
    ni_Live.textContent = ni_LiveNum + ' 人正在听';
  }

  /* 顶部队列角标：列表总集数 */
  const ni_QueueBadge = document.querySelector('#ni_plQueueBadge');
  if (ni_QueueBadge) {
    const ni_Total = ni_PlayerState.episodes.length;
    ni_QueueBadge.textContent = ni_Total > 99 ? '99+' : String(ni_Total);
  }

  /* 评论角标 */
  const ni_CommentNum = document.querySelector('#ni_plCommentNum');
  if (ni_CommentNum) {
    const ni_Comments = Number(ni_Ep.commentCount) || 0;
    ni_CommentNum.textContent = ni_Comments > 99 ? '99+' : String(ni_Comments);
  }

  /* 歌词占位：[Music] + 简介首句作为极淡的背景歌词 */
  const ni_Lyric = document.querySelector('#ni_plLyric');
  if (ni_Lyric) ni_Lyric.textContent = '[Music]';
  const ni_WaveLyric = document.querySelector('#ni_plWaveLyric');
  if (ni_WaveLyric) {
    const ni_Desc = String(ni_Ep.description || '').replace(/\s+/g, ' ').trim();
    ni_WaveLyric.textContent = ni_Desc || (ni_Ep.title || '');
  }

  ni_PlayerState.duration = Number(ni_Ep.duration) || 0;
  ni_PlayerState.liked = ni_IsLoggedIn() && localStorage.getItem('ni_like_' + ni_Ep.id) === '1';
  ni_PlayerState.starred = ni_IsLoggedIn() && localStorage.getItem('ni_fav_' + ni_Ep.id) === '1';

  document.title = (ni_Ep.title || '正在播放') + ' | 正在播放 · 24002120421 倪紫微';

  ni_PlayerBuildWave(ni_Ep);
  ni_PlayerSyncSubscribe();
  ni_PlayerSyncStar();
  ni_PlayerSyncLike();
  ni_PlayerSyncPlayBtn();
  ni_PlayerUpdateProgress();
  ni_PlayerSaveState();
}

/* 生成波形：同一集固定形状，高度 26%~100% */
function ni_PlayerBuildWave(ni_Episode) {
  const ni_Bars = document.querySelector('#ni_plBars');
  const ni_BarsOn = document.querySelector('#ni_plBarsOn');
  if (!ni_Bars || !ni_BarsOn) return;

  const ni_Rand = ni_PlRandomFactory(ni_PlSeedOf(ni_Episode.id + '|' + ni_Episode.title));
  const ni_Count = 68;
  let ni_Html = '';
  for (let ni_I = 0; ni_I < ni_Count; ni_I++) {
    /* 中间高、两端略低，再叠一点随机，接近真实音频波形 */
    const ni_Shape = 0.55 + 0.45 * Math.sin((ni_I / (ni_Count - 1)) * Math.PI);
    const ni_Height = Math.max(16, Math.min(100, Math.round((ni_Shape * 0.72 + ni_Rand() * 0.5) * 100)));
    ni_Html += '<span class="ni_pl_bar" style="height:' + ni_Height + '%"></span>';
  }
  ni_Bars.innerHTML = ni_Html;
  ni_BarsOn.innerHTML = ni_Html;
}

/* 保存播放状态（供个人中心「继续收听」、列表页播放条共用）
 * 统一走 common.js 的 niWritePlaying：写入时盖上 updatedAt + speed，
 * 任何页面读出来都能按真实流逝时间还原，播放页与播放条不会各算一套。 */
function ni_PlayerSaveState() {
  const ni_Ep = ni_PlayerState.episode;
  if (!ni_Ep) return;
  ni_WritePlaying({
    episodeId: ni_Ep.id,
    title: ni_Ep.title,
    podcastName: ni_Ep.podcastName,
    cover: ni_Ep.cover,
    currentTime: ni_PlayerState.currentTime,
    duration: ni_PlayerState.duration,
    paused: !ni_PlayerState.playing,
    speed: ni_PlayerState.speed
  });
}

/* ----------------------------------------------------------------
 * 三、进度（波形）
 * ---------------------------------------------------------------- */
function ni_PlayerUpdateProgress() {
  const ni_BarsOn = document.querySelector('#ni_plBarsOn');
  const ni_Head = document.querySelector('#ni_plWaveHead');
  const ni_Current = document.querySelector('#ni_plTimeCurrent');
  const ni_Left = document.querySelector('#ni_plTimeLeft');
  const ni_Box = document.querySelector('#ni_plWaveBox');
  if (!ni_BarsOn) return;

  const ni_Duration = ni_PlayerState.duration || 1;
  const ni_Percent = Math.max(0, Math.min(100, (ni_PlayerState.currentTime / ni_Duration) * 100));

  ni_BarsOn.style.clipPath = 'inset(0 ' + (100 - ni_Percent) + '% 0 0)';
  if (ni_Head) ni_Head.style.left = ni_Percent + '%';
  if (ni_Current) ni_Current.textContent = ni_FormatDuration(ni_PlayerState.currentTime);
  if (ni_Left) {
    ni_Left.textContent = '-' + ni_FormatDuration(Math.max(0, ni_Duration - ni_PlayerState.currentTime));
  }
  if (ni_Box) ni_Box.setAttribute('aria-valuenow', String(Math.round(ni_Percent)));
}

/* 点击 / 拖拽定位 */
function ni_PlayerInitSeek() {
  const ni_Box = document.querySelector('#ni_plWaveBox');
  if (!ni_Box) return;

  function ni_RatioOf(ni_Event) {
    const ni_Rect = ni_Box.getBoundingClientRect();
    const ni_Point = ni_Event.touches ? ni_Event.touches[0] : ni_Event;
    const ni_Ratio = (ni_Point.clientX - ni_Rect.left) / ni_Rect.width;
    return Math.max(0, Math.min(1, ni_Ratio));
  }

  function ni_Seek(ni_Event) {
    ni_PlayerState.currentTime = ni_RatioOf(ni_Event) * (ni_PlayerState.duration || 0);
    ni_PlayerReanchor();
    ni_PlayerUpdateProgress();
  }

  ni_Box.addEventListener('pointerdown', function (ni_Event) {
    ni_PlayerState.isDragging = true;
    ni_Box.setPointerCapture(ni_Event.pointerId);
    ni_Seek(ni_Event);
  });

  ni_Box.addEventListener('pointermove', function (ni_Event) {
    if (!ni_PlayerState.isDragging) return;
    ni_Seek(ni_Event);
  });

  ni_Box.addEventListener('pointerup', function () {
    if (!ni_PlayerState.isDragging) return;
    ni_PlayerState.isDragging = false;
    ni_PlayerReanchor();
    ni_PlayerSaveState();
  });

  ni_Box.addEventListener('pointercancel', function () {
    ni_PlayerState.isDragging = false;
  });

  /* 键盘：左右方向键 ±15 秒 */
  ni_Box.addEventListener('keydown', function (ni_Event) {
    if (ni_Event.key === 'ArrowLeft') {
      ni_Event.preventDefault();
      ni_PlayerSkip(-15);
    } else if (ni_Event.key === 'ArrowRight') {
      ni_Event.preventDefault();
      ni_PlayerSkip(15);
    }
  });
}

/* 快进 / 快退 */
function ni_PlayerSkip(ni_Seconds) {
  const ni_Duration = ni_PlayerState.duration || 0;
  ni_PlayerState.currentTime = Math.max(0, Math.min(ni_Duration, ni_PlayerState.currentTime + ni_Seconds));
  ni_PlayerReanchor();
  ni_PlayerUpdateProgress();
  ni_PlayerSaveState();
}

/* ----------------------------------------------------------------
 * 四、播放 / 暂停
 * ---------------------------------------------------------------- */
function ni_PlayerTogglePlay() {
  if (ni_PlayerState.playing) {
    ni_PlayerPause();
  } else {
    ni_PlayerPlay();
  }
}

function ni_PlayerPlay() {
  if (!ni_PlayerState.episode) return;
  ni_PlayerState.playing = true;
  ni_PlayerSyncPlayBtn();
  ni_PlayerStartTimer();
  /* 立刻写回「播放中」，这样这一刻切到列表页，下栏播放条也是播放态 */
  ni_PlayerSaveState();
}

function ni_PlayerPause() {
  /* 结算到按下这一下的瞬间，别把不足一个 tick 的零头丢掉 */
  if (ni_PlayerState.playing && !ni_PlayerState.isDragging) {
    const ni_Elapsed = (Date.now() - ni_PlayerState.anchorAt) / 1000;
    const ni_At = ni_PlayerState.anchorTime + ni_Elapsed * ni_PlayerState.speed;
    ni_PlayerState.currentTime = Math.min(
      Number(ni_PlayerState.duration) || ni_At,
      Math.max(ni_PlayerState.anchorTime, ni_At)
    );
    ni_PlayerUpdateProgress();
  }

  ni_PlayerState.playing = false;
  clearInterval(ni_PlayerState.timer);
  ni_PlayerState.timer = null;
  ni_PlayerReanchor();
  ni_PlayerSyncPlayBtn();
  /* 立刻写回「已暂停 + 当前进度」，列表页播放条同步停在同一秒 */
  ni_PlayerSaveState();
}

/* 把计时基准挪到当前进度：拖动 / 快进 / 从别处恢复进度后都要调 */
function ni_PlayerReanchor() {
  ni_PlayerState.anchorTime = ni_PlayerState.currentTime;
  ni_PlayerState.anchorAt = Date.now();
}

function ni_PlayerSyncPlayBtn() {
  const ni_Btn = document.querySelector('#ni_plPlayBtn');
  if (!ni_Btn) return;
  ni_Btn.innerHTML = ni_PlayerState.playing
    ? '<svg viewBox="0 0 46 56" fill="currentColor"><rect x="7" y="4" width="11" height="48" rx="1.4"/><rect x="28" y="4" width="11" height="48" rx="1.4"/></svg>'
    : '<svg viewBox="0 0 46 56" fill="currentColor"><path d="M4 3.5 43 28 4 52.5z"/></svg>';
  ni_Btn.setAttribute('aria-label', ni_PlayerState.playing ? '暂停' : '播放');
}

/* 计时器：按「基准进度 + 真实流逝 × 倍速」推进，
 * 与列表页播放条的推算方式完全一致，切页后进度不会来回跳。 */
let ni_PlayerSaveTick = 0;

function ni_PlayerStartTimer() {
  clearInterval(ni_PlayerState.timer);
  ni_PlayerSaveTick = 0;
  ni_PlayerReanchor();

  ni_PlayerState.timer = setInterval(function () {
    if (ni_PlayerState.isDragging || !ni_PlayerState.playing) return;

    const ni_Elapsed = (Date.now() - ni_PlayerState.anchorAt) / 1000;
    ni_PlayerState.currentTime = ni_PlayerState.anchorTime + ni_Elapsed * ni_PlayerState.speed;

    if (ni_PlayerState.currentTime >= ni_PlayerState.duration) {
      ni_PlayerState.currentTime = ni_PlayerState.duration;
      ni_PlayerUpdateProgress();
      ni_PlayerHandleEnd();
      return;
    }
    ni_PlayerUpdateProgress();

    /* 每 1 秒把进度写一次 localStorage，与列表页播放条的刷新节奏一致 */
    ni_PlayerSaveTick++;
    if (ni_PlayerSaveTick % 4 === 0) ni_PlayerSaveState();
  }, 250);
}

function ni_PlayerHandleEnd() {
  if (ni_PlayerState.mode === 'single') {
    ni_PlayerState.currentTime = 0;
    ni_PlayerUpdateProgress();
    ni_PlayerStartTimer();
    return;
  }

  if (ni_PlayerState.mode === 'shuffle') {
    ni_PlayerSwitchEpisode(Math.floor(Math.random() * ni_PlayerState.episodes.length));
    return;
  }

  ni_PlayerSwitchEpisode(ni_PlayerState.currentIndex + 1);
}

/* ----------------------------------------------------------------
 * 五、切换单集
 * ---------------------------------------------------------------- */
function ni_PlayerSwitchEpisode(ni_Index) {
  const ni_Total = ni_PlayerState.episodes.length;
  if (!ni_Total) return;

  ni_PlayerState.currentIndex = ((ni_Index % ni_Total) + ni_Total) % ni_Total;
  ni_PlayerState.episode = ni_PlayerState.episodes[ni_PlayerState.currentIndex];
  ni_PlayerState.currentTime = 0;

  try {
    window.history.replaceState(null, '', 'player.html?id=' + encodeURIComponent(ni_PlayerState.episode.id));
  } catch (ni_e) {
    /* 忽略 */
  }

  ni_PlayerRenderEpisode();
  ni_PlayerRenderSheet();
  ni_PlayerPlay();
}

/* ----------------------------------------------------------------
 * 六、订阅 / 收藏 / 点赞
 * ---------------------------------------------------------------- */
function ni_PlayerSyncSubscribe() {
  const ni_Btn = document.querySelector('#ni_plSubBtn');
  if (!ni_Btn || !ni_PlayerState.episode) return;

  const ni_On = ni_IsSubscribed(ni_PlayerState.episode.podcastId);
  ni_Btn.classList.toggle('ni_pl_sub_btn_on', ni_On);
  ni_Btn.innerHTML = ni_On
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg><span>已订阅</span>'
    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg><span>订阅</span>';
}

function ni_PlayerInitSubscribe() {
  const ni_Btn = document.querySelector('#ni_plSubBtn');
  if (!ni_Btn) return;

  ni_Btn.addEventListener('click', function () {
    if (!ni_PlayerState.episode) return;
    const ni_PodId = ni_PlayerState.episode.podcastId;
    const ni_Task = ni_ToggleSubscription(ni_PodId);
    if (!ni_Task) return;
    ni_Task.then(function (ni_On) {
        ni_PlayerSyncSubscribe();
        ni_ShowToast(ni_On ? '已订阅「' + (ni_PlayerState.episode.podcastName || '') + '」' : '已取消订阅');
      })
      .catch(function () {
        ni_PlayerSyncSubscribe();
        ni_ShowToast('订阅失败，请稍后再试');
      });
  });
}

function ni_PlayerSyncStar() {
  const ni_Btn = document.querySelector('#ni_plStarBtn');
  if (!ni_Btn) return;
  ni_Btn.classList.toggle('ni_pl_tool_on', ni_PlayerState.starred);
  ni_Btn.setAttribute('aria-pressed', ni_PlayerState.starred ? 'true' : 'false');
}

function ni_PlayerSyncLike() {
  const ni_Btn = document.querySelector('#ni_plLikeBtn');
  const ni_Num = document.querySelector('#ni_plLikeNum');
  if (!ni_Btn || !ni_PlayerState.episode) return;

  const ni_Base = Number(ni_PlayerState.episode.likeCount) || 0;
  ni_Btn.classList.toggle('ni_pl_like_on', ni_PlayerState.liked);
  ni_Btn.setAttribute('aria-pressed', ni_PlayerState.liked ? 'true' : 'false');
  if (ni_Num) ni_Num.textContent = ni_FormatCount(ni_Base + (ni_PlayerState.liked ? 1 : 0));
}

/* ----------------------------------------------------------------
 * 七、播放设置：倍速 + 循环
 * ---------------------------------------------------------------- */
function ni_PlayerSyncChips() {
  document.querySelectorAll('#ni_plSpeedChips .ni_pl_chip').forEach(function (ni_Chip) {
    ni_Chip.classList.toggle('ni_pl_chip_on', Number(ni_Chip.getAttribute('data-ni_speed')) === ni_PlayerState.speed);
  });
  document.querySelectorAll('#ni_plModeChips .ni_pl_chip').forEach(function (ni_Chip) {
    ni_Chip.classList.toggle('ni_pl_chip_on', ni_Chip.getAttribute('data-ni_mode') === ni_PlayerState.mode);
  });
}

function ni_PlayerInitSetting() {
  const ni_Pop = document.querySelector('#ni_plPop');
  const ni_Btn = document.querySelector('#ni_plSettingBtn');
  const ni_SpeedChips = document.querySelector('#ni_plSpeedChips');
  const ni_ModeChips = document.querySelector('#ni_plModeChips');
  if (!ni_Pop || !ni_Btn || !ni_SpeedChips || !ni_ModeChips) return;

  ni_SpeedChips.innerHTML = ni_PLAY_SPEED_LIST.map(function (ni_Speed) {
    return '<button class="ni_pl_chip" type="button" data-ni_speed="' + ni_Speed + '">' +
      (ni_Speed === 1 ? '1.0x' : ni_Speed + 'x') + '</button>';
  }).join('');

  ni_ModeChips.innerHTML = ni_PLAY_MODE_LIST.map(function (ni_Mode) {
    return '<button class="ni_pl_chip" type="button" data-ni_mode="' + ni_Mode.key + '">' +
      ni_Mode.text + '</button>';
  }).join('');

  ni_PlayerSyncChips();

  ni_Btn.addEventListener('click', function (ni_Event) {
    ni_Event.stopPropagation();
    const ni_Open = ni_Pop.hidden;
    ni_Pop.hidden = !ni_Open;
    ni_Btn.setAttribute('aria-expanded', ni_Open ? 'true' : 'false');
  });

  ni_SpeedChips.addEventListener('click', function (ni_Event) {
    const ni_Chip = ni_Event.target.closest('[data-ni_speed]');
    if (!ni_Chip) return;
    ni_PlayerState.speed = Number(ni_Chip.getAttribute('data-ni_speed')) || 1;
    localStorage.setItem('ni_pl_speed', String(ni_PlayerState.speed));
    ni_PlayerSyncChips();
    ni_ShowToast('播放速度：' + (ni_PlayerState.speed === 1 ? '1.0x' : ni_PlayerState.speed + 'x'));
  });

  ni_ModeChips.addEventListener('click', function (ni_Event) {
    const ni_Chip = ni_Event.target.closest('[data-ni_mode]');
    if (!ni_Chip) return;
    ni_PlayerState.mode = ni_Chip.getAttribute('data-ni_mode');
    localStorage.setItem('ni_pl_mode', ni_PlayerState.mode);
    ni_PlayerSyncChips();
    const ni_Found = ni_PLAY_MODE_LIST.find(function (ni_Mode) {
      return ni_Mode.key === ni_PlayerState.mode;
    });
    ni_ShowToast('播放模式：' + (ni_Found ? ni_Found.text : ''));
  });

  document.addEventListener('click', function (ni_Event) {
    if (ni_Pop.hidden) return;
    if (ni_Event.target.closest('#ni_plPop') || ni_Event.target.closest('#ni_plSettingBtn')) return;
    ni_Pop.hidden = true;
    ni_Btn.setAttribute('aria-expanded', 'false');
  });

  document.addEventListener('keydown', function (ni_Event) {
    if (ni_Event.key !== 'Escape' || ni_Pop.hidden) return;
    ni_Pop.hidden = true;
    ni_Btn.setAttribute('aria-expanded', 'false');
  });
}

/* ----------------------------------------------------------------
 * 八、播放列表抽屉
 * ---------------------------------------------------------------- */
function ni_PlayerRenderSheet() {
  const ni_Box = document.querySelector('#ni_plSheetList');
  const ni_Count = document.querySelector('#ni_plSheetCount');
  if (!ni_Box) return;

  if (ni_Count) ni_Count.textContent = String(ni_PlayerState.episodes.length);

  ni_Box.innerHTML = ni_PlayerState.episodes.map(function (ni_Ep, ni_Index) {
    const ni_On = ni_Index === ni_PlayerState.currentIndex ? ' ni_pl_sheet_item_on' : '';
    return '<button class="ni_pl_sheet_item' + ni_On + '" type="button" data-ni_index="' + ni_Index + '">' +
      '<img class="ni_pl_sheet_cover" src="' + ni_EscapeHtml(ni_Ep.cover || '../images/cover-01.svg') + '" alt="">' +
      '<span class="ni_pl_sheet_body">' +
        '<span class="ni_pl_sheet_title">' + ni_EscapeHtml(ni_Ep.title || '') + '</span>' +
        '<span class="ni_pl_sheet_sub">' + ni_EscapeHtml(ni_Ep.podcastName || '') + ' · ' +
          ni_FormatDuration(ni_Ep.duration) + '</span>' +
      '</span></button>';
  }).join('');
}

function ni_PlayerSetSheet(ni_Open) {
  const ni_Sheet = document.querySelector('#ni_plSheet');
  if (!ni_Sheet) return;
  ni_Sheet.hidden = !ni_Open;
  document.body.style.overflow = ni_Open ? 'hidden' : '';
}

function ni_PlayerInitSheet() {
  const ni_Sheet = document.querySelector('#ni_plSheet');
  const ni_List = document.querySelector('#ni_plSheetList');
  if (!ni_Sheet || !ni_List) return;

  ni_PlayerRenderSheet();

  ['#ni_plPlaylistBtn', '#ni_plChevBtn'].forEach(function (ni_Selector) {
    const ni_Btn = document.querySelector(ni_Selector);
    if (ni_Btn) ni_Btn.addEventListener('click', function () { ni_PlayerSetSheet(true); });
  });

  ni_Sheet.addEventListener('click', function (ni_Event) {
    /* 关闭：遮罩、右上角 × 两条路径都要生效 */
    if (ni_Event.target.closest('[data-ni_sheet-close]') || ni_Event.target.closest('#ni_plSheetClose')) {
      ni_PlayerSetSheet(false);
      return;
    }
    const ni_Item = ni_Event.target.closest('[data-ni_index]');
    if (!ni_Item) return;
    const ni_Index = Number(ni_Item.getAttribute('data-ni_index'));
    ni_PlayerSetSheet(false);
    ni_PlayerSwitchEpisode(ni_Index);
  });

  document.addEventListener('keydown', function (ni_Event) {
    if (ni_Event.key === 'Escape' && !ni_Sheet.hidden) ni_PlayerSetSheet(false);
  });
}

/* ----------------------------------------------------------------
 * 八之二、单集简介抽屉
 * 原 episode.html 的简介、章节并到播放器页，布局仍是播放器那一套，
 * 只是内容跟着当前单集走。
 * ---------------------------------------------------------------- */
function ni_PlayerRenderInfo() {
  const ni_Body = document.querySelector('#ni_plInfoBody');
  if (!ni_Body) return;

  const ni_Ep = ni_PlayerState.episode;
  if (!ni_Ep) {
    ni_Body.innerHTML = '<p class="ni_pl_info_desc">正在加载…</p>';
    return;
  }

  const ni_MetaParts = [];
  if (ni_Ep.podcastName) ni_MetaParts.push(ni_Ep.podcastName);
  if (ni_Ep.duration) ni_MetaParts.push(ni_FormatDuration(ni_Ep.duration));
  if (ni_Ep.playCount) ni_MetaParts.push(ni_FormatCount(ni_Ep.playCount) + ' 次播放');

  const ni_Desc = String(ni_Ep.description || '').trim();
  const ni_Chapters = Array.isArray(ni_Ep.chapters) ? ni_Ep.chapters : [];

  let ni_Html = '<div class="ni_pl_info_meta">' + ni_EscapeHtml(ni_MetaParts.join(' · ')) + '</div>';

  ni_Html += '<p class="ni_pl_info_desc">' +
    (ni_Desc ? ni_EscapeHtml(ni_Desc) : '本期暂无文字简介') + '</p>';

  if (ni_Chapters.length) {
    ni_Html += '<div class="ni_pl_info_sub">章节</div>';
    ni_Html += ni_Chapters.map(function (ni_Chap) {
      const ni_Time = Number(ni_Chap.time) || 0;
      return '<button class="ni_pl_info_chapter" type="button" data-ni_seek="' + ni_Time + '">' +
        '<span class="ni_pl_info_time">' + ni_FormatDuration(ni_Time) + '</span>' +
        '<span class="ni_pl_info_chap_title">' + ni_EscapeHtml(ni_Chap.title || '') + '</span>' +
      '</button>';
    }).join('');
  }

  ni_Body.innerHTML = ni_Html;
}

function ni_PlayerSetInfo(ni_Open) {
  const ni_Sheet = document.querySelector('#ni_plInfoSheet');
  if (!ni_Sheet) return;
  if (ni_Open) ni_PlayerRenderInfo();
  ni_Sheet.hidden = !ni_Open;
  document.body.style.overflow = ni_Open ? 'hidden' : '';
}

function ni_PlayerInitInfo() {
  const ni_Sheet = document.querySelector('#ni_plInfoSheet');
  if (!ni_Sheet) return;

  const ni_Btn = document.querySelector('#ni_plInfoBtn');
  if (ni_Btn) {
    ni_Btn.addEventListener('click', function () {
      if (!ni_PlayerState.episode) {
        ni_ShowToast('还在加载这一集');
        return;
      }
      ni_PlayerSetInfo(true);
    });
  }

  ni_Sheet.addEventListener('click', function (ni_Event) {
    if (ni_Event.target.closest('[data-ni_info-close]') || ni_Event.target.closest('#ni_plInfoClose')) {
      ni_PlayerSetInfo(false);
      return;
    }

    /* 点章节跳到对应时间点继续播放 */
    const ni_Chap = ni_Event.target.closest('[data-ni_seek]');
    if (!ni_Chap) return;
    const ni_Sec = Number(ni_Chap.getAttribute('data-ni_seek')) || 0;
    ni_PlayerSetInfo(false);
    ni_PlayerState.currentTime = Math.max(0, Math.min(ni_PlayerState.duration || 0, ni_Sec));
    ni_PlayerUpdateProgress();
    ni_PlayerSaveState();
    ni_ShowToast('已跳到 ' + ni_FormatDuration(ni_Sec));
  });

  document.addEventListener('keydown', function (ni_Event) {
    if (ni_Event.key === 'Escape' && !ni_Sheet.hidden) ni_PlayerSetInfo(false);
  });
}

/* ----------------------------------------------------------------
 * 九、按钮绑定
 * ---------------------------------------------------------------- */
function ni_PlayerInitControls() {
  const ni_PlayBtn = document.querySelector('#ni_plPlayBtn');
  const ni_Back15 = document.querySelector('#ni_plBack15');
  const ni_Fwd30 = document.querySelector('#ni_plFwd30');
  const ni_LikeBtn = document.querySelector('#ni_plLikeBtn');
  const ni_StarBtn = document.querySelector('#ni_plStarBtn');
  const ni_ShareBtn = document.querySelector('#ni_plShareBtn');
  const ni_Back = document.querySelector('#ni_plBack');
  const ni_Queue = document.querySelector('#ni_plQueueBtn');
  const ni_Comment = document.querySelector('#ni_plCommentBtn');

  if (ni_PlayBtn) ni_PlayBtn.addEventListener('click', ni_PlayerTogglePlay);
  if (ni_Back15) ni_Back15.addEventListener('click', function () { ni_PlayerSkip(-15); });
  if (ni_Fwd30) ni_Fwd30.addEventListener('click', function () { ni_PlayerSkip(30); });

  if (ni_LikeBtn) {
    ni_LikeBtn.addEventListener('click', function () {
      if (!ni_PlayerState.episode || !ni_RequireLogin('点赞单集')) return;
      ni_PlayerState.liked = !ni_PlayerState.liked;
      localStorage.setItem('ni_like_' + ni_PlayerState.episode.id, ni_PlayerState.liked ? '1' : '0');
      ni_PlayerSyncLike();
      ni_ShowToast(ni_PlayerState.liked ? '已点赞' : '已取消点赞');
    });
  }

  if (ni_StarBtn) {
    ni_StarBtn.addEventListener('click', function () {
      if (!ni_PlayerState.episode || !ni_RequireLogin('收藏单集')) return;
      ni_PlayerState.starred = !ni_PlayerState.starred;
      localStorage.setItem('ni_fav_' + ni_PlayerState.episode.id, ni_PlayerState.starred ? '1' : '0');
      ni_PlayerSyncStar();
      ni_ShowToast(ni_PlayerState.starred ? '已收藏这一集' : '已取消收藏');
    });
  }

  if (ni_ShareBtn) {
    ni_ShareBtn.addEventListener('click', function () {
      if (!ni_PlayerState.episode) return;
      const ni_Url = window.location.href;
      if (navigator.share) {
        navigator.share({ title: ni_PlayerState.episode.title, url: ni_Url }).catch(function () {});
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(ni_Url).then(function () {
          ni_ShowToast('链接已复制，可分享给好友');
        }).catch(function () {
          ni_ShowToast('当前环境不支持分享');
        });
      } else {
        ni_ShowToast('当前环境不支持分享');
      }
    });
  }

  if (ni_Queue) {
    ni_Queue.addEventListener('click', function () { ni_PlayerSetSheet(true); });
  }

  if (ni_Comment) {
    ni_Comment.addEventListener('click', function () {
      const ni_Count = Number(ni_PlayerState.episode && ni_PlayerState.episode.commentCount) || 0;
      ni_ShowToast('本集共 ' + ni_Count + ' 条评论');
    });
  }

  /* 收起播放器：回到上一页，没有来源则回发现页 */
  if (ni_Back) {
    ni_Back.addEventListener('click', function () {
      if (window.history.length > 1) {
        window.history.back();
      } else {
        window.location.href = 'index.html';
      }
    });
  }

  /* 空格播放 / 暂停，左右方向键 ±15 秒 */
  document.addEventListener('keydown', function (ni_Event) {
    const ni_Tag = (ni_Event.target.tagName || '').toLowerCase();
    if (ni_Tag === 'input' || ni_Tag === 'textarea' || ni_Tag === 'select') return;
    if (ni_Event.code === 'Space') {
      ni_Event.preventDefault();
      ni_PlayerTogglePlay();
    } else if (ni_Event.key === 'ArrowLeft') {
      ni_PlayerSkip(-15);
    } else if (ni_Event.key === 'ArrowRight') {
      ni_PlayerSkip(15);
    }
  });
}

/* ----------------------------------------------------------------
 * 十、数据加载
 * ---------------------------------------------------------------- */
async function ni_LoadPlayerData() {
  const ni_TargetId = ni_GetQuery('id');

  try {
    /* 1. 列表：只用于底部播放列表抽屉与上下集切换 */
    const ni_EpisodeData = await ni_FetchEpisodes({ page: 1, size: 50 });
    const ni_List = ni_EpisodeData.list || [];

    /* 2. 当前这一集：有 id 就按 id 查详情。
          标题 / 封面 / 时长 / 简介 / 章节全部取自同一条记录，
          查不到就明确提示，绝不拿列表第一条顶替 —— 这是「点哪个节目
          就必须显示哪个节目」的底线。 */
    let ni_Episode = null;
    if (ni_TargetId) {
      try {
        const ni_Detail = await ni_FetchEpisodeDetail(ni_TargetId);
        ni_Episode = ni_Detail.episode || ni_Detail;
        if (ni_Episode && ni_Episode.id !== ni_TargetId) ni_Episode = null;
      } catch (ni_Err) {
        ni_Episode = null;
      }
    } else if (ni_List.length) {
      ni_Episode = ni_List[0];
    }

    if (!ni_Episode || !ni_Episode.id) {
      ni_PlayerShowMissing();
      return;
    }

    /* 3. 列表里若有同一集，用详情覆盖，避免两处字段（尤其封面）不一致 */
    const ni_Found = ni_List.findIndex(function (ni_Ep) {
      return ni_Ep.id === ni_Episode.id;
    });
    if (ni_Found > -1) {
      ni_List[ni_Found] = Object.assign({}, ni_List[ni_Found], ni_Episode);
    } else {
      ni_List.unshift(ni_Episode);
    }

    ni_PlayerState.episodes = ni_List;
    ni_PlayerState.currentIndex = Math.max(0, ni_List.findIndex(function (ni_Ep) {
      return ni_Ep.id === ni_Episode.id;
    }));
    ni_PlayerState.episode = ni_List[ni_PlayerState.currentIndex];

    /* 继承播放状态：同一集才恢复进度。
     * 如果下栏播放器正在播这一集，进入本页必须接着播（按钮是暂停图标、
     * 进度条继续走）；下栏是暂停，本页也停在暂停。
     * 两边共用 ni_playing 这一份状态，不再各开一套计时。 */
    const ni_Resolved = ni_ResolvePlaying();
    let ni_Resume = false;

    if (ni_Resolved && ni_Resolved.episodeId === ni_PlayerState.episode.id) {
      const ni_D = Number(ni_PlayerState.episode.duration) || ni_Resolved.duration || 0;
      let ni_At = Math.max(0, Number(ni_Resolved.currentTime) || 0);
      if (ni_D > 0) ni_At = Math.min(ni_At, ni_D);
      ni_PlayerState.currentTime = ni_At;

      /* 已经播完的不自动续播，从头等用户点播放 */
      const ni_Finished = ni_D > 0 && ni_At >= ni_D - 0.5;
      ni_Resume = !ni_Resolved.paused && !ni_Finished;
    }

    if (ni_Resume) ni_PlayerState.playing = true;

    ni_PlayerRenderEpisode();
    ni_PlayerRenderSheet();

    /* 恢复「播放中」：按钮显示暂停、计时器接着走 */
    if (ni_Resume) ni_PlayerPlay();
  } catch (ni_Error) {
    console.error('[niLoadPlayerData] 加载失败：', ni_Error);
    const ni_Title = document.querySelector('#ni_plTitle');
    if (ni_Title) ni_Title.textContent = '加载失败，请返回重试';
    ni_ShowToast('播放数据加载失败');
  }
}

/* 找不到这一集：只给提示，不展示任何其他单集，避免图文张冠李戴 */
function ni_PlayerShowMissing() {
  ni_PlayerState.episode = null;
  ni_PlayerState.episodes = [];
  ni_PlayerState.duration = 0;
  ni_PlayerState.currentTime = 0;

  const ni_Title = document.querySelector('#ni_plTitle');
  if (ni_Title) ni_Title.textContent = '没有找到这一集';

  /* 封面与背景图一并隐藏，避免残留别的节目封面 */
  const ni_Art = document.querySelector('#ni_plCover');
  if (ni_Art) {
    ni_Art.removeAttribute('src');
    ni_Art.style.visibility = 'hidden';
  }
  const ni_Bg = document.querySelector('#ni_plBgImg');
  if (ni_Bg) {
    ni_Bg.removeAttribute('src');
    ni_Bg.style.visibility = 'hidden';
  }

  const ni_Pod = document.querySelector('#ni_plPod');
  if (ni_Pod) {
    ni_Pod.textContent = '节目可能已下架，或链接有误';
    ni_Pod.removeAttribute('href');
  }

  const ni_Live = document.querySelector('#ni_plLiveText');
  if (ni_Live) ni_Live.textContent = '';

  const ni_CommentNum = document.querySelector('#ni_plCommentNum');
  if (ni_CommentNum) ni_CommentNum.textContent = '0';

  const ni_Caption = document.querySelector('#ni_plCaption');
  if (ni_Caption) ni_Caption.textContent = 'PODCAST';

  const ni_QueueBadge = document.querySelector('#ni_plQueueBadge');
  if (ni_QueueBadge) ni_QueueBadge.textContent = '0';

  ni_PlayerUpdateProgress();
  ni_PlayerSyncPlayBtn();

  document.title = '没有找到这一集 · 24002120421 倪紫微';
  ni_ShowToast('没有找到这一集，可能已下架');
}

/* ----------------------------------------------------------------
 * 十一、页面初始化
 * ---------------------------------------------------------------- */
document.addEventListener('DOMContentLoaded', function () {
  const ni_SavedSpeed = Number(localStorage.getItem('ni_pl_speed'));
  if (ni_SavedSpeed > 0) ni_PlayerState.speed = ni_SavedSpeed;
  const ni_SavedMode = localStorage.getItem('ni_pl_mode');
  if (ni_SavedMode) ni_PlayerState.mode = ni_SavedMode;

  ni_PlayerInitSetting();
  ni_PlayerInitSeek();
  ni_PlayerInitControls();
  ni_PlayerInitSubscribe();
  ni_PlayerInitSheet();
  ni_PlayerInitInfo();
  ni_LoadPlayerData();
});

window.addEventListener('beforeunload', function () {
  clearInterval(ni_PlayerState.timer);
  ni_PlayerSaveState();
});

/* 切到别的标签页 / 最小化：立刻落盘一次，列表页播放条读到时进度不会偏旧 */
document.addEventListener('visibilitychange', function () {
  if (document.hidden) ni_PlayerSaveState();
});
