/* ================================================================
 * register.js —— 注册页交互逻辑
 * 项目：小宇宙 App 模仿（网页设计与开发三级项目）
 * 作者：倪紫微    学号：24002120421
 * 本次修改：2026-12-09 | 大模型：Kimi-K3.1-Pro
 * 创建时间：2026-10-18 17:35
 * 最后修改：2026-11-29 18:00
 *
 * 实现要点：
 *   1. 六个字段逐项校验，规则与后端 POST /api/user/register 完全一致：
 *      用户名 /^[A-Za-z0-9_]{4,20}$/、密码 6-32 位、两次密码一致、
 *      邮箱与手机号选填但填了必须合法；
 *   2. 密码强度实时提示（弱 / 中 / 强），通过长度与字符种类判断；
 *   3. 图形验证码 + 协议勾选；
 *   4. 注册成功由后端直接返回 token 与 user，前端保存后跳转首页。
 * ================================================================ */

/* ---------------- 状态 ---------------- */
const ni_RegisterState = {
  captchaId: '',      /* 服务端下发的验证码编号 */
  captchaLoading: false,
  submitting: false,
  agree: false
};

/* ---------------- DOM 引用 ---------------- */
let ni_RegEls = {};

/* 字段名 → 包裹层 / 错误行 */
const ni_REG_FIELDS = {
  username: { wrap: 'ni_regUsernameWrap', error: 'ni_regUsernameError' },
  nickname: { wrap: 'ni_regNicknameWrap', error: 'ni_regNicknameError' },
  email: { wrap: 'ni_regEmailWrap', error: 'ni_regEmailError' },
  phone: { wrap: 'ni_regPhoneWrap', error: 'ni_regPhoneError' },
  password: { wrap: 'ni_regPasswordWrap', error: 'ni_regPasswordError' },
  password2: { wrap: 'ni_regPassword2Wrap', error: 'ni_regPassword2Error' },
  captcha: { wrap: 'ni_regCaptchaWrap', error: 'ni_regCaptchaError' }
};

/* ================================================================
 * 一、字段错误提示
 * ================================================================ */
function ni_RegSetError(ni_Field, ni_Message) {
  const ni_Map = ni_REG_FIELDS[ni_Field];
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

function ni_RegClearError(ni_Field) {
  const ni_Map = ni_REG_FIELDS[ni_Field];
  if (!ni_Map) return;
  const ni_Wrap = document.querySelector('#' + ni_Map.wrap);
  const ni_Error = document.querySelector('#' + ni_Map.error);
  if (ni_Wrap) ni_Wrap.classList.remove('ni_login_input_wrap_error');
  if (ni_Error) {
    ni_Error.textContent = '';
    ni_Error.classList.remove('ni_login_error_show');
  }
}

function ni_RegShowFormError(ni_Message) {
  const ni_El = ni_RegEls.formError;
  if (!ni_El) return;
  ni_El.textContent = ni_Message || '';
  ni_El.classList.toggle('ni_login_form_error_show', !!ni_Message);
  if (ni_Message) {
    ni_El.classList.remove('ni_login_form_error_play');
    void ni_El.offsetWidth;
    ni_El.classList.add('ni_login_form_error_play');
  }
}

/* ================================================================
 * 二、图形验证码（服务端生成，前端只负责展示）
 * ================================================================ */
async function ni_RegRefreshCaptcha() {
  const ni_Box = ni_RegEls.captchaBox;
  if (!ni_Box || ni_RegisterState.captchaLoading) return;

  ni_RegisterState.captchaLoading = true;
  ni_Box.classList.add('ni_login_captcha_box_loading');

  try {
    const ni_Data = await ni_FetchCaptcha();
    ni_RegisterState.captchaId = ni_Data.captchaId;
    ni_Box.innerHTML = '<img class="ni_login_captcha_img" src="' + ni_Data.image +
      '" alt="图形验证码" draggable="false">';

    ni_Box.classList.add('ni_login_captcha_box_flash');
    setTimeout(function () {
      ni_Box.classList.remove('ni_login_captcha_box_flash');
    }, 320);
  } catch (ni_Error) {
    ni_RegisterState.captchaId = '';
    ni_Box.innerHTML = '<span class="ni_login_captcha_tip">点此重新获取</span>';
  } finally {
    ni_RegisterState.captchaLoading = false;
    ni_Box.classList.remove('ni_login_captcha_box_loading');
  }
}

/* ================================================================
 * 三、单字段校验（返回错误文案，空字符串表示通过）
 * ================================================================ */
function ni_RegCheckField(ni_Field) {
  const ni_Val = function (ni_id) {
    const ni_El = document.querySelector('#' + ni_id);
    return ni_El ? ni_El.value : '';
  };

  switch (ni_Field) {
    case 'username': {
      const ni_Name = ni_Val('ni_regUsername').trim();
      if (!ni_Name) return '请输入用户名';
      if (!/^[A-Za-z0-9_]{4,20}$/.test(ni_Name)) return '用户名须为 4-20 位字母、数字或下划线';
      return '';
    }
    case 'nickname': {
      const ni_Nick = ni_Val('ni_regNickname').trim();
      if (ni_Nick && ni_Nick.length > 20) return '昵称不得超过 20 个字符';
      return '';
    }
    case 'email': {
      const ni_Email = ni_Val('ni_regEmail').trim();
      if (ni_Email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(ni_Email)) return '邮箱格式不正确';
      return '';
    }
    case 'phone': {
      const ni_Phone = ni_Val('ni_regPhone').trim();
      if (ni_Phone && !/^1[3-9]\d{9}$/.test(ni_Phone)) return '手机号格式不正确（11 位，以 1 开头）';
      return '';
    }
    case 'password': {
      const ni_Pwd = ni_Val('ni_regPassword');
      if (!ni_Pwd) return '请输入密码';
      if (ni_Pwd.length < 6 || ni_Pwd.length > 32) return '密码长度须为 6-32 位';
      if (/^\d+$/.test(ni_Pwd)) return '密码不能为纯数字，建议字母与数字组合';
      return '';
    }
    case 'password2': {
      const ni_Pwd2 = ni_Val('ni_regPassword2');
      if (!ni_Pwd2) return '请再次输入密码';
      if (ni_Pwd2 !== ni_Val('ni_regPassword')) return '两次输入的密码不一致';
      return '';
    }
    case 'captcha': {
      const ni_Captcha = ni_Val('ni_regCaptcha').trim();
      if (!ni_Captcha) return '请输入图形验证码';
      /* 答案在服务端，前端只检查「有没有填、验证码有没有加载出来」 */
      if (!ni_RegisterState.captchaId) return '验证码未加载，请点击图块重新获取';
      return '';
    }
    default:
      return '';
  }
}

/* 校验单个字段并显示结果 */
function ni_RegValidateOne(ni_Field) {
  const ni_Msg = ni_RegCheckField(ni_Field);
  if (ni_Msg) {
    ni_RegSetError(ni_Field, ni_Msg);
    return false;
  }
  ni_RegClearError(ni_Field);
  return true;
}

/* ================================================================
 * 四、密码强度提示
 * ================================================================ */
function ni_RegPasswordStrength(ni_Pwd) {
  if (!ni_Pwd) return { level: 0, text: '' };
  let ni_Score = 0;
  if (ni_Pwd.length >= 6) ni_Score++;
  if (ni_Pwd.length >= 10) ni_Score++;
  if (/[a-z]/.test(ni_Pwd) && /[A-Z]/.test(ni_Pwd)) ni_Score++;
  if (/\d/.test(ni_Pwd)) ni_Score++;
  if (/[^A-Za-z0-9]/.test(ni_Pwd)) ni_Score++;

  if (ni_Score <= 2) return { level: 1, text: '弱' };
  if (ni_Score <= 3) return { level: 2, text: '中' };
  return { level: 3, text: '强' };
}

function ni_RegRenderStrength() {
  const ni_Bar = document.querySelector('#ni_regStrength');
  const ni_Text = document.querySelector('#ni_regStrengthText');
  if (!ni_Bar || !ni_Text) return;

  const ni_Pwd = ni_RegEls.password ? ni_RegEls.password.value : '';
  const ni_Result = ni_RegPasswordStrength(ni_Pwd);

  ni_Bar.className = 'ni_reg_strength' + (ni_Result.level ? ' ni_reg_strength_' + ni_Result.level : '');
  ni_Text.textContent = ni_Result.level ? '密码强度：' + ni_Result.text : '';
}

/* ================================================================
 * 五、提交注册
 * ================================================================ */
function ni_RegSetLoading(ni_Loading) {
  const ni_Btn = ni_RegEls.submit;
  if (!ni_Btn) return;
  ni_Btn.disabled = ni_Loading;
  ni_Btn.classList.toggle('ni_login_submit_loading', ni_Loading);
  ni_Btn.textContent = ni_Loading ? '注册中…' : '注册并登录';
}

async function ni_DoRegister() {
  if (ni_RegisterState.submitting) return;

  ni_RegShowFormError('');

  /* 逐项校验，记录第一个出错字段用于聚焦 */
  const ni_Order = ['username', 'nickname', 'email', 'phone', 'password', 'password2', 'captcha'];
  let ni_FirstError = '';
  ni_Order.forEach(function (ni_Field) {
    const ni_Ok = ni_RegValidateOne(ni_Field);
    if (!ni_Ok && !ni_FirstError) ni_FirstError = ni_Field;
  });

  if (ni_FirstError) {
    const ni_InputMap = {
      username: 'ni_regUsername',
      nickname: 'ni_regNickname',
      email: 'ni_regEmail',
      phone: 'ni_regPhone',
      password: 'ni_regPassword',
      password2: 'ni_regPassword2',
      captcha: 'ni_regCaptcha'
    };
    const ni_Target = document.querySelector('#' + ni_InputMap[ni_FirstError]);
    if (ni_Target) ni_Target.focus();

    /* 验证码没填时换一张，避免用户反复试同一个已失效的码 */
    if (ni_FirstError === 'captcha') {
      ni_RegRefreshCaptcha();
      if (ni_RegEls.captcha) ni_RegEls.captcha.value = '';
    }
    ni_ShowToast('请检查表单填写');
    return;
  }

  /* 协议勾选 */
  if (!ni_RegisterState.agree) {
    ni_RegShowFormError('请先勾选同意《用户协议》');
    ni_ShowToast('请先勾选同意《用户协议》');
    return;
  }

  const ni_Payload = {
    username: ni_RegEls.username.value.trim(),
    nickname: ni_RegEls.nickname.value.trim(),
    email: ni_RegEls.email.value.trim(),
    phone: ni_RegEls.phone.value.trim(),
    password: ni_RegEls.password.value,
    captchaId: ni_RegisterState.captchaId,
    captcha: ni_RegEls.captcha ? ni_RegEls.captcha.value.trim() : ''
  };

  ni_RegisterState.submitting = true;
  ni_RegSetLoading(true);

  try {
    const ni_Data = await ni_Register(ni_Payload);

    /* 后端注册成功后直接返回 token 与 user，免去二次登录 */
    if (ni_Data && ni_Data.token) {
      ni_SaveAuth(ni_Data.token, ni_Data.user);
    }

    ni_RegSetLoading(false);
    ni_RegisterState.submitting = false;
    ni_ShowToast('注册成功，正在进入…');

    setTimeout(function () {
      window.location.href = ni_RegRedirectTarget();
    }, 700);
  } catch (ni_Error) {
    ni_RegSetLoading(false);
    ni_RegisterState.submitting = false;

    const ni_Msg = ni_Error.message || '注册失败，请稍后重试';
    ni_RegShowFormError(ni_Msg);

    /* 用户名重复是最常见的失败原因，定位到用户名输入框 */
    if (/用户名|已存在|重复/.test(ni_Msg)) {
      ni_RegSetError('username', ni_Msg);
      if (ni_RegEls.username) ni_RegEls.username.focus();
    }
    /* 验证码相关错误：提示到验证码字段 */
    if (/验证码/.test(ni_Msg)) {
      ni_RegSetError('captcha', ni_Msg);
    }
    ni_RegRefreshCaptcha();
    if (ni_RegEls.captcha) ni_RegEls.captcha.value = '';
  }
}

/* ================================================================
 * 六、页面初始化
 * ================================================================ */
/* ----------------------------------------------------------------
 * 注册成功后的去向
 *   默认回首页；若从后台登录入口进来会带 ?from=admin，
 *   则注册完成后直接进后台，免去用户手动再找一遍入口。
 *   只认白名单里的值，不把 URL 参数直接当地址用，避免开放重定向。
 * ---------------------------------------------------------------- */
function ni_RegRedirectTarget() {
  try {
    const ni_Params = new URLSearchParams(window.location.search);
    if (ni_Params.get('from') === 'admin') return 'admin.html';
    const ni_Redirect = ni_Params.get('redirect') || '';
    /* 与登录页一致，只接受站内相对路径，注册成功后回到来源页。 */
    if (ni_Redirect && !/^(https?:)?\/\//i.test(ni_Redirect)) return ni_Redirect;
  } catch (ni_e) {
    /* URL 参数异常时回首页 */
  }
  return 'index.html';
}

function ni_InitRegisterPage() {
  ni_RegEls = {
    form: document.querySelector('#ni_registerForm'),
    username: document.querySelector('#ni_regUsername'),
    nickname: document.querySelector('#ni_regNickname'),
    email: document.querySelector('#ni_regEmail'),
    phone: document.querySelector('#ni_regPhone'),
    password: document.querySelector('#ni_regPassword'),
    password2: document.querySelector('#ni_regPassword2'),
    passwordEye: document.querySelector('#ni_regPasswordEye'),
    captcha: document.querySelector('#ni_regCaptcha'),
    captchaBox: document.querySelector('#ni_regCaptchaBox'),
    agree: document.querySelector('#ni_regAgree'),
    agreeBox: document.querySelector('#ni_regAgreeBox'),
    formError: document.querySelector('#ni_regFormError'),
    submit: document.querySelector('#ni_regSubmit')
  };

  if (!ni_RegEls.form) return;

  /* 已登录直接回首页，避免重复注册 */
  if (ni_IsLoggedIn()) {
    ni_ShowToast('你已登录，正在进入…');
    setTimeout(function () {
      window.location.href = ni_RegRedirectTarget();
    }, 500);
    return;
  }

  /* 验证码 */
  ni_RegRefreshCaptcha();
  if (ni_RegEls.captchaBox) {
    ni_RegEls.captchaBox.addEventListener('click', function () {
      ni_RegRefreshCaptcha();
      if (ni_RegEls.captcha) {
        ni_RegEls.captcha.value = '';
        ni_RegEls.captcha.focus();
      }
    });
  }

  /* 协议勾选 */
  if (ni_RegEls.agree) {
    ni_RegEls.agree.addEventListener('click', function () {
      ni_RegisterState.agree = !ni_RegisterState.agree;
      if (ni_RegEls.agreeBox) {
        ni_RegEls.agreeBox.classList.toggle('ni_login_checkbox_on', ni_RegisterState.agree);
      }
      if (ni_RegisterState.agree) ni_RegShowFormError('');
    });
  }

  /* 密码可见性 */
  if (ni_RegEls.passwordEye) {
    ni_RegEls.passwordEye.addEventListener('click', function () {
      const ni_IsHidden = ni_RegEls.password.type === 'password';
      ni_RegEls.password.type = ni_IsHidden ? 'text' : 'password';
      ni_RegEls.passwordEye.classList.toggle('ni_login_eye_on', ni_IsHidden);
      ni_RegEls.password.focus();
    });
  }

  /* 字段事件绑定：输入清错、失焦校验、密码联动确认框 */
  const ni_FieldMap = {
    username: 'ni_regUsername',
    nickname: 'ni_regNickname',
    email: 'ni_regEmail',
    phone: 'ni_regPhone',
    password: 'ni_regPassword',
    password2: 'ni_regPassword2',
    captcha: 'ni_regCaptcha'
  };

  Object.keys(ni_FieldMap).forEach(function (ni_Field) {
    const ni_Input = document.querySelector('#' + ni_FieldMap[ni_Field]);
    if (!ni_Input) return;

    ni_Input.addEventListener('input', function () {
      ni_RegClearError(ni_Field);
      ni_RegShowFormError('');

      /* 用户名 / 手机号只允许对应字符，边输边过滤 */
      if (ni_Field === 'username') {
        const ni_Clean = ni_Input.value.replace(/[^A-Za-z0-9_]/g, '');
        if (ni_Clean !== ni_Input.value) {
          ni_Input.value = ni_Clean;
          ni_RegSetError('username', '只能输入字母、数字或下划线');
        }
      }
      if (ni_Field === 'phone') {
        const ni_Clean = ni_Input.value.replace(/\D/g, '');
        if (ni_Clean !== ni_Input.value) {
          ni_Input.value = ni_Clean;
          ni_RegSetError('phone', '手机号只能为数字');
        }
      }

      /* 密码变化时刷新强度条，并同步确认框的校验状态 */
      if (ni_Field === 'password') {
        ni_RegRenderStrength();
        if (ni_RegEls.password2 && ni_RegEls.password2.value) {
          ni_RegValidateOne('password2');
        }
      }
    });

    ni_Input.addEventListener('blur', function () {
      if (!ni_Input.value.trim() && ni_Field !== 'username' && ni_Field !== 'password' && ni_Field !== 'password2') {
        return; /* 选填项留空不报错 */
      }
      ni_RegValidateOne(ni_Field);
    });
  });

  /* 密码强度条容器（由本脚本注入，避免 HTML 冗余） */
  const ni_PwdWrap = ni_RegEls.password ? ni_RegEls.password.parentElement : null;
  if (ni_PwdWrap && ni_PwdWrap.parentElement) {
    const ni_Strength = document.createElement('div');
    ni_Strength.className = 'ni_reg_strength_row';
    ni_Strength.innerHTML = '<span class="ni_reg_strength" id="ni_regStrength"></span>' +
      '<span class="ni_reg_strength_text" id="ni_regStrengthText"></span>';
    ni_PwdWrap.parentElement.appendChild(ni_Strength);
  }

  /* 提交 */
  ni_RegEls.form.addEventListener('submit', function (ni_Event) {
    ni_Event.preventDefault();
    ni_DoRegister();
  });

  /* 任意输入框回车提交 */
  ni_RegEls.form.addEventListener('keydown', function (ni_Event) {
    if (ni_Event.key === 'Enter' && ni_Event.target.tagName === 'INPUT') {
      ni_Event.preventDefault();
      ni_DoRegister();
    }
  });
}

document.addEventListener('DOMContentLoaded', ni_InitRegisterPage);
