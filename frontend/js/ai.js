/* ================================================================
 * ai.js —— AI 知识库问答页逻辑
 * 项目：小宇宙 App 模仿（网页设计与开发三级项目 · LLM 实验）
 * 作者：倪紫微    学号：24002120421
 * 本次修改：2026-12-06 | 大模型：Kimi-K3.1-Pro
 * 创建时间：2026-12-01 11:20
 *
 * 流程：
 *   1. 页面加载时请求 GET /api/ai/health，显示知识库与模型状态
 *   2. 用户提问 → POST /api/ai/chat（后端检索 + 调用大模型）
 *   3. 渲染答案气泡、引用来源与生成模式标记
 *   4. 请求期间禁用发送按钮，并显示三点跳动占位
 * ================================================================ */

'use strict';

const ni_AiState = {
  busy: false
};

/* ---------------- 一、渲染工具 ---------------- */

/* 把纯文本答案转为安全 HTML：先转义，再保留换行 */
function ni_AiTextToHtml(ni_Text) {
  return ni_EscapeHtml(ni_Text).replace(/\n/g, '<br>');
}

/* 追加一条消息，返回气泡元素 */
function ni_AiAppendMessage(ni_Role, ni_InnerHtml) {
  const ni_Msgs = document.querySelector('#ni_aiMsgs');
  if (!ni_Msgs) return null;

  const ni_Msg = document.createElement('div');
  ni_Msg.className = 'ni_ai_msg ' + (ni_Role === 'user' ? 'ni_ai_msg_user' : 'ni_ai_msg_bot');
  ni_Msg.innerHTML = '<div class="ni_ai_bubble">' + ni_InnerHtml + '</div>';
  ni_Msgs.appendChild(ni_Msg);

  /* 滚到最新一条，留一点底部余量避免被输入条挡住 */
  requestAnimationFrame(function () {
    ni_Msgs.scrollIntoView({ block: 'end', behavior: 'smooth' });
  });

  return ni_Msg.querySelector('.ni_ai_bubble');
}

/* 思考中占位 */
function ni_AiAppendLoading() {
  return ni_AiAppendMessage('bot',
    '<span class="ni_ai_dots" aria-label="正在思考"><span></span><span></span><span></span></span>');
}

/* 引用来源列表 */
function ni_AiRenderSources(ni_Sources) {
  if (!ni_Sources || !ni_Sources.length) return '';

  const ni_Items = ni_Sources.map(function (ni_Item, ni_Index) {
    const ni_Percent = Math.round((Number(ni_Item.score) || 0) * 100);
    return '<div class="ni_ai_source">' +
      '<span class="ni_ai_source_score">相似度 ' + ni_Percent + '%</span>' +
      '<b>[资料' + (ni_Index + 1) + ']</b> ' + ni_EscapeHtml(ni_Item.docName) +
      ' · 片段 #' + (Number(ni_Item.chunkIndex) + 1) +
      '</div>';
  }).join('');

  return '<div class="ni_ai_sources">' +
    '<span class="ni_ai_sources_title">引用来源</span>' + ni_Items +
    '</div>';
}

/* 生成模式标记 */
function ni_AiModeLabel(ni_Mode) {
  if (ni_Mode === 'llm') return '由大模型基于知识库生成';
  if (ni_Mode === 'fallback') return '未配置模型 · 展示检索原文';
  if (ni_Mode === 'empty') return '知识库为空';
  return '';
}

/* ---------------- 二、健康状态 ---------------- */

async function ni_AiLoadHealth() {
  const ni_El = document.querySelector('#ni_aiStatus');
  if (!ni_El) return;

  try {
    const ni_Data = await ni_AiHealth();
    const ni_ModelText = ni_Data.llmReady ? '大模型已连接' : '未配置 API Key（降级模式）';
    ni_El.textContent = ni_ModelText + ' · 文档 ' + ni_Data.docCount + ' 篇 / 切片 ' + ni_Data.chunkCount + ' 段';
    ni_El.classList.toggle('ni_ai_status_ok', !!ni_Data.llmReady);
    ni_El.classList.toggle('ni_ai_status_warn', !ni_Data.llmReady);
  } catch (ni_Error) {
    ni_El.textContent = '知识库状态获取失败：' + ni_Error.message;
    ni_El.classList.add('ni_ai_status_warn');
  }
}

/* ---------------- 三、提问 ---------------- */

async function ni_AiAsk(ni_Question) {
  const ni_QuestionText = String(ni_Question || '').trim();
  if (!ni_QuestionText || ni_AiState.busy) return;

  ni_AiState.busy = true;
  const ni_Input = document.querySelector('#ni_aiInput');
  const ni_Send = document.querySelector('#ni_aiSend');
  if (ni_Input) ni_Input.value = '';
  if (ni_Send) {
    ni_Send.disabled = true;
    ni_Send.textContent = '思考中';
  }

  ni_AiAppendMessage('user', ni_AiTextToHtml(ni_QuestionText));
  const ni_Bubble = ni_AiAppendLoading();

  try {
    const ni_Data = await ni_AiChat(ni_QuestionText, 4);
    if (!ni_Bubble) return;

    let ni_Html = ni_AiTextToHtml(ni_Data.answer || '（没有返回内容）');
    ni_Html += ni_AiRenderSources(ni_Data.sources);

    const ni_ModeText = ni_AiModeLabel(ni_Data.mode);
    if (ni_ModeText) {
      ni_Html += '<span class="ni_ai_mode">' + ni_EscapeHtml(ni_ModeText) + '</span>';
    }

    ni_Bubble.innerHTML = ni_Html;
  } catch (ni_Error) {
    if (ni_Bubble) {
      ni_Bubble.innerHTML = ni_AiTextToHtml('抱歉，回答失败：' + ni_Error.message);
    }
    ni_ShowToast('问答失败：' + ni_Error.message);
  } finally {
    ni_AiState.busy = false;
    if (ni_Send) {
      ni_Send.disabled = false;
      ni_Send.textContent = '发送';
    }
    if (ni_Input) ni_Input.focus();
    const ni_Msgs = document.querySelector('#ni_aiMsgs');
    if (ni_Msgs) ni_Msgs.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }
}

/* ---------------- 四、初始化 ---------------- */

function ni_InitAi() {
  const ni_Form = document.querySelector('#ni_aiForm');
  const ni_Input = document.querySelector('#ni_aiInput');

  if (ni_Form) {
    ni_Form.addEventListener('submit', function (ni_Event) {
      ni_Event.preventDefault();
      ni_AiAsk(ni_Input ? ni_Input.value : '');
    });
  }

  /* 快捷问题：点击即发送 */
  document.querySelectorAll('[data-ni_q]').forEach(function (ni_Btn) {
    ni_Btn.addEventListener('click', function () {
      ni_AiAsk(ni_Btn.getAttribute('data-ni_q'));
    });
  });

  ni_AiLoadHealth();

  if (ni_Input) {
    /* 移动端键盘弹起时，把对话区滚到最新消息 */
    ni_Input.addEventListener('focus', function () {
      const ni_Msgs = document.querySelector('#ni_aiMsgs');
      if (ni_Msgs) ni_Msgs.scrollIntoView({ block: 'end' });
    });
  }
}

document.addEventListener('DOMContentLoaded', ni_InitAi);
