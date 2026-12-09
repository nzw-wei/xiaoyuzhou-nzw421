/* ================================================================
 * login.js —— 登录页交互逻辑
 * 项目：小宇宙 App 模仿（网页设计与开发三级项目）
 * 作者：倪紫微    学号：24002120421
 * 本次修改：2026-12-09 | 大模型：Kimi-K3.1-Pro
 * 创建时间：2026-10-11 15:20
 * 最后修改：2026-11-29 14:25（验证码改为服务端生成 + 服务端校验）
 *
 * 实现要点：
 *   1. 图形验证码：由 GET /api/captcha 下发 SVG 图片与 captchaId，
 *      答案只存服务端，前端拿不到明文；提交时把 captchaId + 用户输入
 *      一起发给服务端校验，一次一用、5 分钟过期，无法绕过接口；
 *   2. 字段级校验 + 抖动动画 + 表单级错误提示；
 *   3. 密码可见性切换（眼睛按钮）；
 *   4. 「记住账号」写入 localStorage，下次进入自动回填；
 *   5. 登录成功保存 token 与用户信息，管理员直达后台，普通用户按 ?redirect= 回来源页；
 *   6. 已登录用户按角色进入对应页面，不再展示登录表单。
 * ================================================================ */

/* ---------------- 状态 ---------------- */
const ni_LoginState = {
  captchaId: '',      /* 服务端下发的验证码编号 */
  captchaLoading: false,
  submitting: false,
  remember: false
};

/* ---------------- DOM 引用（DOM 就绪后赋值） ---------------- */
let ni_LoginEls = {};

/* ================================================================
 * 一、图形验证码（服务端生成，前端只负责展示）
 * ================================================================ */

/* 向服务端要一张新验证码：拿到 captchaId 与 SVG 图片 */
async function ni_RefreshCaptcha() {
  const ni_Box = ni_LoginEls.captchaBox;
  if (!ni_Box || ni_LoginState.captchaLoading) return;

  ni_LoginState.captchaLoading = true;
  ni_Box.classList.add('ni_login_captcha_box_loading');

  try {
    const ni_Data = await ni_FetchCaptcha();
    ni_LoginState.captchaId = ni_Data.captchaId;

    /* 用 img 承载 SVG，点击 img 也能重新获取 */
    ni_Box.innerHTML = '<img class="ni_login_captcha_img" src="' + ni_Data.image +
      '" alt="图形验证码" draggable="false">';

    ni_Box.classList.add('ni_login_captcha_box_flash');
    setTimeout(function () {
      ni_Box.classList.remove('ni_login_captcha_box_flash');
    }, 320);
  } catch (ni_Error) {
    ni_LoginState.captchaId = '';
    ni_Box.innerHTML = '<span class="ni_login_captcha_tip">点此重新获取</span>';
  } finally {
    ni_LoginState.captchaLoading = false;
    ni_Box.classList.remove('ni_login_captcha_box_loading');
  }
}

/* 前端只做「有没有填」的预检，正确与否交给服务端判定 */
function ni_CheckCaptcha() {
  const ni_Input = ni_LoginEls.captcha;
  if (!ni_Input) return false;
  const ni_Value = ni_Input.value.trim();
  if (!ni_Value) {
    ni_SetFieldError('captcha', '请输入图形验证码');
    return false;
  }
  if (!ni_LoginState.captchaId) {
    ni_SetFieldError('captcha', '验证码未加载，请点击图块重新获取');
    return false;
  }
  return true;
}

/* ================================================================
 * 二、字段校验与提示
 * ================================================================ */

/* 字段名 → 包裹层 / 错误行 的元素 id 映射 */
const ni_LOGIN_FIELDS = {
  username: { wrap: 'ni_usernameWrap', error: 'ni_usernameError', input: 'ni_username' },
  password: { wrap: 'ni_passwordWrap', error: 'ni_passwordError', input: 'ni_password' },
  captcha: { wrap: 'ni_captchaWrap', error: 'ni_captchaError', input: 'ni_captcha' }
};

/* 显示字段错误：红框 + 抖动 600ms + 错误文案 */
function ni_SetFieldError(ni_Field, ni_Message) {
  const ni_Map = ni_LOGIN_FIELDS[ni_Field];
  if (!ni_Map) return;
  const ni_Wrap = document.querySelector('#' + ni_Map.wrap);
  const ni_Error = document.querySelector('#' + ni_Map.error);

  if (ni_Wrap) {
    ni_Wrap.classList.add('ni_login_input_wrap_error');
    setTimeout(function () {
      ni_Wrap.classList.remove('ni_login_input_wrap_error');
    }, 600);
  }
  if (ni_Error) {
    ni_Error.textContent = ni_Message;
    ni_Error.classList.add('ni_login_error_show');
  }
}

/* 清除字段错误 */
function ni_ClearFieldError(ni_Field) {
  const ni_Map = ni_LOGIN_FIELDS[ni_Field];
  if (!ni_Map) return;
  const ni_Wrap = document.querySelector('#' + ni_Map.wrap);
  const ni_Error = document.querySelector('#' + ni_Map.error);
  if (ni_Wrap) ni_Wrap.classList.remove('ni_login_input_wrap_error');
  if (ni_Error) {
    ni_Error.textContent = '';
    ni_Error.classList.remove('ni_login_error_show');
  }
}

/* 清除全部字段错误 */
function ni_ClearAllFieldError() {
  Object.keys(ni_LOGIN_FIELDS).forEach(ni_ClearFieldError);
  ni_ShowFormError('');
}

/* 表单级错误（接口返回的账号密码错误等） */
function ni_ShowFormError(ni_Message) {
  const ni_El = ni_LoginEls.formError;
  if (!ni_El) return;
  ni_El.textContent = ni_Message || '';
  ni_El.classList.toggle('ni_login_form_error_show', !!ni_Message);
  if (ni_Message) {
    /* 重播一次进入动画 */
    ni_El.classList.remove('ni_login_form_error_play');
    void ni_El.offsetWidth;
    ni_El.classList.add('ni_login_form_error_play');
  }
}

/* ================================================================
 * 三、密码可见性 / 记住账号
 * ================================================================ */
function ni_InitPasswordEye() {
  const ni_Eye = ni_LoginEls.eye;
  const ni_Password = ni_LoginEls.password;
  if (!ni_Eye || !ni_Password) return;

  ni_Eye.addEventListener('click', function () {
    const ni_IsHidden = ni_Password.type === 'password';
    ni_Password.type = ni_IsHidden ? 'text' : 'password';
    ni_Eye.classList.toggle('ni_login_eye_on', ni_IsHidden);
    ni_Eye.setAttribute('aria-label', ni_IsHidden ? '隐藏密码' : '显示密码');
    /* 切到明文后把光标放回末尾，避免体验中断 */
    ni_Password.focus();
    const ni_Len = ni_Password.value.length;
    try {
      ni_Password.setSelectionRange(ni_Len, ni_Len);
    } catch (ni_e) {
      /* 部分浏览器对某些 input 类型不支持，忽略 */
    }
  });
}

/* 读取「记住账号」的本地记录并回填 */
function ni_InitRemember() {
  let ni_SavedName = '';
  try {
    ni_SavedName = localStorage.getItem('ni_login_remember') || '';
  } catch (ni_e) {
    ni_SavedName = '';
  }

  if (ni_SavedName) {
    ni_LoginState.remember = true;
    if (ni_LoginEls.rememberBox) ni_LoginEls.rememberBox.classList.add('ni_login_checkbox_on');
    if (ni_LoginEls.username) ni_LoginEls.username.value = ni_SavedName;
    /* 自动聚焦到密码框，符合「记住账号」的使用预期 */
    if (ni_LoginEls.password) ni_LoginEls.password.focus();
  }

  if (ni_LoginEls.remember) {
    ni_LoginEls.remember.addEventListener('click', function () {
      ni_LoginState.remember = !ni_LoginState.remember;
      if (ni_LoginEls.rememberBox) {
        ni_LoginEls.rememberBox.classList.toggle('ni_login_checkbox_on', ni_LoginState.remember);
      }
    });
  }
}

/* ================================================================
 * 四、提交登录
 * ================================================================ */

/* 校验账号与密码，返回是否通过 */
function ni_ValidateLoginForm() {
  let ni_Valid = true;

  const ni_Name = ni_LoginEls.username ? ni_LoginEls.username.value.trim() : '';
  const ni_Pwd = ni_LoginEls.password ? ni_LoginEls.password.value : '';

  if (!ni_Name) {
    ni_SetFieldError('username', '请输入账号');
    ni_Valid = false;
  } else if (ni_Name.length < 3 || ni_Name.length > 20) {
    ni_SetFieldError('username', '账号长度应为 3-20 位');
    ni_Valid = false;
  }

  if (!ni_Pwd) {
    ni_SetFieldError('password', '请输入密码');
    ni_Valid = false;
  } else if (ni_Pwd.length < 6 || ni_Pwd.length > 32) {
    ni_SetFieldError('password', '密码长度应为 6-32 位');
    ni_Valid = false;
  }

  if (!ni_CheckCaptcha()) ni_Valid = false;

  return ni_Valid;
}

/* 提交按钮的加载态 */
function ni_SetLoginLoading(ni_Loading) {
  const ni_Btn = ni_LoginEls.submit;
  if (!ni_Btn) return;
  ni_Btn.disabled = ni_Loading;
  ni_Btn.classList.toggle('ni_login_submit_loading', ni_Loading);
  ni_Btn.textContent = ni_Loading ? '登录中…' : '登录';
}

/* 登录成功后的跳转目标：优先 ?redirect=，兜底首页 */
function ni_GetRedirectTarget() {
  const ni_Redirect = ni_GetQuery('redirect');
  if (!ni_Redirect) return 'index.html';
  /* 只接受站内相对路径，防止被拼出外链 */
  if (/^(https?:)?\/\//i.test(ni_Redirect)) return 'index.html';
  return ni_Redirect;
}

/* 管理员始终进入后台；普通用户才按来源页回跳。 */
function ni_GetLoginTarget(ni_User) {
  return ni_User && ni_User.role === 'admin' ? 'admin.html' : ni_GetRedirectTarget();
}

async function ni_DoLogin() {
  if (ni_LoginState.submitting) return;

  ni_ClearAllFieldError();
  if (!ni_ValidateLoginForm()) {
    ni_ShowToast('请检查表单填写');
    return;
  }

  const ni_Name = ni_LoginEls.username.value.trim();
  const ni_Pwd = ni_LoginEls.password.value;
  const ni_Captcha = ni_LoginEls.captcha ? ni_LoginEls.captcha.value.trim() : '';

  ni_LoginState.submitting = true;
  ni_SetLoginLoading(true);

  try {
    /* 验证码答案在服务端比对，前端只上送 captchaId + 用户输入 */
    const ni_Data = await ni_Login(ni_Name, ni_Pwd, ni_LoginState.captchaId, ni_Captcha);

    /* 后端返回 { token, user, expiresIn } */
    ni_SaveAuth(ni_Data.token, ni_Data.user);

    /* 记住账号：只存账号名，不存密码 */
    try {
      if (ni_LoginState.remember) {
        localStorage.setItem('ni_login_remember', ni_Name);
      } else {
        localStorage.removeItem('ni_login_remember');
      }
    } catch (ni_e) {
      /* 隐私模式下写入失败，不影响登录 */
    }

    ni_SetLoginLoading(false);
    ni_LoginState.submitting = false;
    ni_ShowToast('登录成功，正在进入…');

    const ni_Target = ni_GetLoginTarget(ni_Data.user);
    setTimeout(function () {
      window.location.href = ni_Target;
    }, 600);
  } catch (ni_Error) {
    ni_SetLoginLoading(false);
    ni_LoginState.submitting = false;

    /* 登录失败统一提示，并强制换一张验证码（旧 captchaId 已在服务端作废） */
    ni_ShowFormError(ni_Error.message || '登录失败，请稍后重试');
    if (ni_LoginEls.captcha) ni_LoginEls.captcha.value = '';
    await ni_RefreshCaptcha();
  }
}

/* ================================================================
 * 五、页面初始化
 * ================================================================ */
function ni_InitLoginPage() {
  ni_LoginEls = {
    form: document.querySelector('#ni_loginForm'),
    username: document.querySelector('#ni_username'),
    password: document.querySelector('#ni_password'),
    captcha: document.querySelector('#ni_captcha'),
    captchaBox: document.querySelector('#ni_captchaBox'),
    eye: document.querySelector('#ni_passwordEye'),
    remember: document.querySelector('#ni_remember'),
    rememberBox: document.querySelector('#ni_rememberBox'),
    formError: document.querySelector('#ni_formError'),
    submit: document.querySelector('#ni_loginSubmit')
  };

  if (!ni_LoginEls.form) return;

  /* 注册入口保留来源页；后台注册仍使用原有管理员注册流。 */
  const ni_ToReg = document.querySelector('#ni_loginToReg');
  if (ni_ToReg) {
    const ni_Redirect = ni_GetRedirectTarget();
    if (ni_Redirect === 'admin.html') {
      ni_ToReg.href = 'register.html?from=admin';
      ni_ToReg.textContent = '注册后台账号';
    } else if (ni_Redirect !== 'index.html') {
      ni_ToReg.href = 'register.html?redirect=' + encodeURIComponent(ni_Redirect);
    }
  }

  /* 已登录：直接进入目标页，避免重复登录 */
  if (ni_IsLoggedIn()) {
    ni_ShowToast('你已登录，正在进入…');
    setTimeout(function () {
      window.location.href = ni_GetLoginTarget(ni_GetUser());
    }, 500);
    return;
  }

  /* 初始化验证码 */
  ni_RefreshCaptcha();
  if (ni_LoginEls.captchaBox) {
    ni_LoginEls.captchaBox.addEventListener('click', function () {
      ni_RefreshCaptcha();
      if (ni_LoginEls.captcha) {
        ni_LoginEls.captcha.value = '';
        ni_LoginEls.captcha.focus();
      }
    });
  }

  /* 记住账号 + 密码可见性 */
  ni_InitRemember();
  ni_InitPasswordEye();

  /* 输入即清除错误 */
  ['username', 'password', 'captcha'].forEach(function (ni_Field) {
    const ni_Input = ni_LoginEls[ni_Field];
    if (!ni_Input) return;
    ni_Input.addEventListener('input', function () {
      ni_ClearFieldError(ni_Field);
      ni_ShowFormError('');
    });
    /* 失焦时对已填写内容做一次即时校验，提升反馈效率 */
    ni_Input.addEventListener('blur', function () {
      if (!ni_Input.value.trim()) return;
      if (ni_Field === 'username' && ni_Input.value.trim().length < 3) {
        ni_SetFieldError('username', '账号长度应为 3-20 位');
      }
      if (ni_Field === 'password' && ni_Input.value.length < 6) {
        ni_SetFieldError('password', '密码长度应为 6-32 位');
      }
    });
  });

  /* 回车提交（captcha 输入框内回车同样触发） */
  if (ni_LoginEls.captcha) {
    ni_LoginEls.captcha.addEventListener('keydown', function (ni_Event) {
      if (ni_Event.key === 'Enter') {
        ni_Event.preventDefault();
        ni_DoLogin();
      }
    });
    /* 验证码只上送不比对：答案在服务端，用户开始输入后清掉旧错误提示 */
    ni_LoginEls.captcha.addEventListener('input', function () {
      if (ni_LoginEls.captcha.value.trim()) ni_ClearFieldError('captcha');
    });
  }

  /* 表单提交 */
  ni_LoginEls.form.addEventListener('submit', function (ni_Event) {
    ni_Event.preventDefault();
    ni_DoLogin();
  });
}

document.addEventListener('DOMContentLoaded', ni_InitLoginPage);
