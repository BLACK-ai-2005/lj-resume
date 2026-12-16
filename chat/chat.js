const input = document.getElementById('input');
const sendBtn = document.getElementById('send');
const messages = document.getElementById('messages');
const clearBtn = document.getElementById('clearBtn');
const personaSelect = document.getElementById('persona');

/* 本地开发打 localhost，线上打 Render —— 否则本地和线上只能二选一 */
const isLocal = location.protocol === 'file:'
  || location.hostname === 'localhost'
  || location.hostname === '127.0.0.1';

const API_BASE = isLocal
  ? 'http://localhost:3000'
  : 'https://lj-server.onrender.com';

const API = API_BASE + '/api/chat';

/* ===== 登录态（弹窗）=====
   登录成功后把 token 存 localStorage，之后每次请求带 Authorization: Bearer <token> */
const authMask = document.getElementById('authMask');
const authClose = document.getElementById('authClose');
const authTabs = document.querySelectorAll('.auth-tab');
const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');

const loginUser = document.getElementById('loginUser');
const loginPass = document.getElementById('loginPass');
const loginError = document.getElementById('loginError');

const regUser = document.getElementById('regUser');
const regPass = document.getElementById('regPass');
const regPass2 = document.getElementById('regPass2');
const regError = document.getElementById('regError');

let token = localStorage.getItem('authToken') || '';
let currentUser = localStorage.getItem('authUser') || '';

/* 打开弹窗并切到指定表单 */
function openAuth(mode) {
  authMask.hidden = false;
  switchAuth(mode || 'login');
}

function closeAuth() {
  authMask.hidden = true;
}

/* 登录 / 注册 两个 tab 的切换 */
function switchAuth(mode) {
  authTabs.forEach(function (tab) {
    tab.classList.toggle('active', tab.dataset.mode === mode);
  });

  loginForm.hidden = mode !== 'login';
  registerForm.hidden = mode !== 'register';

  loginError.textContent = '';
  loginError.style.color = '';
  regError.textContent = '';

  (mode === 'login' ? loginUser : regUser).focus();
}

authTabs.forEach(function (tab) {
  tab.addEventListener('click', function () { switchAuth(tab.dataset.mode); });
});

authClose.addEventListener('click', closeAuth);

/* 点遮罩空白处也关 */
authMask.addEventListener('click', function (e) {
  if (e.target === authMask) closeAuth();
});

if (!token) openAuth('login');           // 没登录就弹出来

/* 登录 */
loginForm.addEventListener('submit', async function (e) {
  e.preventDefault();

  const username = loginUser.value.trim();
  const password = loginPass.value;

  if (!username || !password) {
    loginError.textContent = '用户名和密码都要填';
    return;
  }

  try {
    const res = await fetch(API_BASE + '/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: username, password: password })
    });

    const data = await res.json();

    if (!res.ok) {
      loginError.textContent = data.reply || '登录失败';
      return;
    }

    token = data.token;
    currentUser = data.username;
    localStorage.setItem('authToken', token);
    localStorage.setItem('authUser', currentUser);

    loginPass.value = '';
    closeAuth();
  } catch (err) {
    loginError.textContent = '连不上服务器';
  }
});

/* 注册 */
registerForm.addEventListener('submit', async function (e) {
  e.preventDefault();

  const username = regUser.value.trim();
  const password = regPass.value;
  const password2 = regPass2.value;

  if (username.length < 2 || username.length > 20) {
    regError.textContent = '用户名需要 2-20 个字符';
    return;
  }
  if (password.length < 6) {
    regError.textContent = '密码至少 6 位';
    return;
  }
  if (password !== password2) {
    regError.textContent = '两次输入的密码不一致';
    return;
  }

  try {
    const res = await fetch(API_BASE + '/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: username, password: password })
    });

    const data = await res.json();

    if (!res.ok) {
      regError.textContent = data.reply || '注册失败';
      return;
    }

    // 注册成功：清空表单，切到登录
    regUser.value = '';
    regPass.value = '';
    regPass2.value = '';

    switchAuth('login');
    loginUser.value = username;
    loginError.textContent = '注册成功，请登录';
    loginError.style.color = '#2a8a4a';
  } catch (err) {
    regError.textContent = '连不上服务器';
  }
});
const STORE_KEY = 'chatHistory';   // localStorage 里的键名

const history = [];     // 对话历史：服务器不记事，只能靠前端每次带上去

/* 造一个气泡，挂到消息区，顺手滚到底部 */
function addBubble(text, who) {
  const div = document.createElement('div');
  div.className = 'bubble ' + who;
  div.textContent = text;
  messages.appendChild(div);
  messages.scrollTop = messages.scrollHeight;   // 新消息进来就滚到底
  return div;
}

/* 把 history 存进 localStorage（只能存字符串，所以要 JSON.stringify） */
function saveHistory() {
  localStorage.setItem(STORE_KEY, JSON.stringify(history));
}

/* 打开页面时，把上次的对话读回来重新画一遍 */
function restoreHistory() {
  const raw = localStorage.getItem(STORE_KEY);
  if (!raw) return;                    // 没有存档，直接返回

  const saved = JSON.parse(raw);       // 字符串 → 数组
  history.push(...saved);              // 一次性塞回 history

  saved.forEach(function (m) {
    const b = addBubble('', m.role === 'user' ? 'user' : 'ai');

    if (m.role === 'user') {
      b.textContent = m.content;       // 用户输入永远当纯文本，绝不当 HTML 解析
    } else if (typeof marked === 'undefined' || typeof DOMPurify === 'undefined') {
      b.textContent = m.content;       // 库没加载，退回纯文本
    } else {
      b.innerHTML = DOMPurify.sanitize(marked.parse(m.content));
    }
  });
}

async function send() {
  const text = input.value.trim();
  if (!text) return;                     // 空内容不发

  if (!token) {
    openAuth('login');                   // 没登录就弹登录框
    return;
  }

  addBubble(text, 'user');               // 先把自己的话挂上去
  input.value = '';

  history.push({ role: 'user', content: text });   // 存进历史

  const pending = addBubble('思考中…', 'ai pending');   // 占位气泡

  try {
    const res = await fetch(API, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + token     // ← 标准写法：Bearer + token，后端靠它认人
      },
      body: JSON.stringify({
        messages: history,
        persona: personaSelect.value            // 只传角色名，提示词在后端
      })   // 整个历史一起发，模型才「记得」
    });

    if (res.status === 401) {
      localStorage.removeItem('authToken');    // token 失效（比如后端重启），清掉
      token = '';
      openAuth('login');                       // 弹登录框
      throw new Error('登录已失效，请重新登录');
    }

    if (!res.ok) {
      const data = await res.json();                 // 失败时后端回的还是普通 JSON
      throw new Error(data.reply || '服务器返回 ' + res.status);
    }

    pending.textContent = '';                        // 清掉「思考中…」，准备接字
    pending.classList.remove('pending');

    const reader = res.body.getReader();             // 拿到流的读取器
    const decoder = new TextDecoder();               // 字节 → 文字
    let buffer = '';                                 // 还没凑成完整一行的残余
    let full = '';                                   // 拼好的完整回复

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;                               // 流结束了

      buffer += decoder.decode(value, { stream: true });   // stream: true 让多字节字符不被切断

      const lines = buffer.split('\n');
      buffer = lines.pop();                          // 最后一段可能只读到半行，留到下一轮

      for (const line of lines) {
        const t = line.trim();
        if (!t.startsWith('data:')) continue;        // 心跳、空行，跳过

        const payload = t.slice(5).trim();           // 去掉 "data:" 这 5 个字符
        if (payload === '[DONE]') continue;          // 结束标记

        try {
          const obj = JSON.parse(payload);
          const piece = obj.choices[0].delta.content || '';   // 一小块文字
          full += piece;

          if (typeof marked === 'undefined' || typeof DOMPurify === 'undefined') {
            pending.textContent = full;              // 库挂了也别白屏，退化成纯文本
          } else {
            pending.innerHTML = DOMPurify.sanitize(marked.parse(full));   // 边收边渲染
          }

          messages.scrollTop = messages.scrollHeight;
        } catch (e) {
          /* 半行 JSON 解析不了，静默跳过，下一块会补上 */
        }
      }
    }

    if (full) {
      history.push({ role: 'assistant', content: full });   // 存完整回复，不是碎片
      saveHistory();
    }

  } catch (err) {
    pending.textContent = '出错了：' + err.message;
    pending.classList.remove('pending');
    pending.classList.add('error');
    console.error(err);
  }
}

sendBtn.addEventListener('click', send);

input.addEventListener('keydown', function (e) {
  if (e.key === 'Enter') send();        // 回车也能发
});

/* 清空：数组、存档、界面三个都要清，少一个就会「删了又回来」 */
clearBtn.addEventListener('click', function () {
  if (!confirm('清空全部对话？')) return;

  history.length = 0;                   // const 数组，改内容不算换绑
  localStorage.removeItem(STORE_KEY);
  messages.innerHTML = '';
});

/* 切换角色：人设变了，旧对话会打架，直接开新对话 */
personaSelect.addEventListener('change', function () {
  history.length = 0;
  localStorage.removeItem(STORE_KEY);
  messages.innerHTML = '';
  addBubble('已切换角色，新对话开始', 'ai pending');
});

restoreHistory();      // 页面加载最后一步：把上次的对话画回来
