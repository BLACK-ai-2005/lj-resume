const input = document.getElementById('input');
const sendBtn = document.getElementById('send');
const messages = document.getElementById('messages');
const clearBtn = document.getElementById('clearBtn');
const personaSelect = document.getElementById('persona');

/* 本地开发打 localhost，线上打 Render —— 否则本地和线上只能二选一 */
const isLocal = location.protocol === 'file:'
  || location.hostname === 'localhost'
  || location.hostname === '127.0.0.1';

const API = isLocal
  ? 'http://localhost:3000/api/chat'
  : 'https://lj-server.onrender.com/api/chat';

/* 访问口令：不在代码里写死，用页面上的输入条要，存本地 */
const tokenBar = document.getElementById('tokenBar');
const tokenInput = document.getElementById('tokenInput');
const tokenBtn = document.getElementById('tokenBtn');

let token = localStorage.getItem('chatToken') || '';

if (!token) tokenBar.hidden = false;      // 没口令就把输入条亮出来

function saveToken() {
  const t = tokenInput.value.trim();
  if (!t) return;

  token = t;
  localStorage.setItem('chatToken', token);
  tokenBar.hidden = true;
  tokenInput.value = '';
}

tokenBtn.addEventListener('click', saveToken);

tokenInput.addEventListener('keydown', function (e) {
  if (e.key === 'Enter') saveToken();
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
    tokenBar.hidden = false;             // 亮出口令条，等用户填
    tokenInput.focus();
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
        'x-token': token                       // ← 带上口令，后端才认
      },
      body: JSON.stringify({
        messages: history,
        persona: personaSelect.value            // 只传角色名，提示词在后端
      })   // 整个历史一起发，模型才「记得」
    });

    if (res.status === 401) {
      localStorage.removeItem('chatToken');    // 口令不对，清掉
      token = '';
      tokenBar.hidden = false;                 // 亮出输入条重新填
      throw new Error('口令不对，重新输入');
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
