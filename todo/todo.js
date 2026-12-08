/* ============================================================
   ① 数据：所有待办都存在这个数组里，它是唯一的"真相"
   ============================================================ */

let currentFilter = 'all';   // 当前筛选：all | active | done


const saved = localStorage.getItem('todos');    // 上次存下的字符串（没存过 = null）
const todos = saved ? JSON.parse(saved) : [];   // 有就拆包还原，没有就从空数组开始

const list   = document.getElementById('list');
const input  = document.getElementById('input');
const addBtn = document.getElementById('addBtn');
const delAll = document.getElementById('delAll');
const fAll    = document.getElementById('fAll');
const fActive = document.getElementById('fActive');
const fDone   = document.getElementById('fDone');
const countEl = document.getElementById('count');
const newText = document.getAnimations('newText');
const deadlineInput = document.getElementById('deadline');





/* ============================================================
   ② 画一遍：把 todos 原样画到页面上
   规则：每次数据变了，就重跑这个函数 —— 先清空，再重建
   ============================================================ */

function save() {
  localStorage.setItem('todos', JSON.stringify(todos));   // 打包成字符串存起来
}

function getVisible() {
  if (currentFilter === 'active') {
    return todos.filter(function (todo) { return !todo.done; });
  }
  if (currentFilter === 'done') {
    return todos.filter(function (todo) { return todo.done; });
  }
  return todos;
}

function countLeft() {
  let count = 0;                          // 计数器，从 0 开始

  let i = todos.length - 1;
  while ( i >= 0) {
    if (!todos[i].done) {                 // 这一条没完成
      count++;                            // 记一笔
    }
    i--;
  }

  return count;
}

function createItem(todo) {
  const li = document.createElement('li');
    const textSpan = document.createElement('span');   // 专门装文字的盒子
    textSpan.textContent = todo.text;
    li.appendChild(textSpan);

    if (todo.deadline) {                    // 有日期才加
  const dateEl = document.createElement('small');
  dateEl.textContent = todo.deadline;
  dateEl.className = 'date';
  textSpan.appendChild(dateEl);         // 附在文字后面
}
    if (isOverdue(todo)) li.classList.add('overdue');


    if (todo.done) li.classList.add('done');              // 已完成 → 加 class，CSS 负责画删除线

    /* --- 动作 A：点这一条，切换完成状态 --- */
    li.addEventListener('click', function () {
      todo.done = !todo.done;                             // 改数据
      render();                                           // 重画
    });

     /*--- 动作 C：点 ✎，编辑这一条 ---*/ 
    const pen = document.createElement('button');
    pen.textContent = '✎';
    pen.className = 'pen';
    pen.addEventListener('click', function (e) {    
      e.stopPropagation();   

      const newText = prompt('改成什么？', todo.text);   // 第二个参数是预填的默认值 

      if (newText === null) return;           // 点了取消
      if (!newText.trim()) return;            // 空内容不保存

      todo.text = newText.trim();            // 改数据          
                
      render();
    });

     li.appendChild(pen);

    /* --- 动作 B：点 ×，删掉这一条 --- */
    const del = document.createElement('button');
    del.textContent = '×';
    del.className = 'del';
    del.addEventListener('click', function (e) {
      e.stopPropagation();                                // 阻止冒泡，否则会连带触发 li 的点击
      const realIndex = todos.indexOf(todo);              // 在 todos 里找「这个对象」在第几个
      todos.splice(realIndex, 1);                         // 从数组里删掉第 index 个
      render();
    });
    
    li.appendChild(del);

    
  return li;                    // 还是交出 li
}

function isOverdue(todo) {
  if (!todo.deadline) return false;    // 没设日期，不算过期
  if (todo.done) return false;         // 已完成，不算过期

  const today = new Date().toISOString().slice(0, 10);   // '2026-12-08'
  return todo.deadline < today;        // 字符串直接比
}

function render() {
  list.innerHTML = '';                                    // 重置画布（不清就会重复叠加）

  const nodes = getVisible().map(createItem); 
  list.append(...nodes);    // ← 拆开，一次全挂上

  countEl.textContent = '还有 ' + countLeft() + ' 条未完成';

  save();                                                 // 画完顺手存盘，不会漏
}

render();                                                 // ④ 启动：加载时先画一次


/* ============================================================
   ③ 动作 C：输入框 + 添加按钮
   ============================================================ */

addBtn.addEventListener('click', function () {
  const text = input.value.trim();                        // 取输入值，去掉首尾空格
  if (!text) return;                                      // 空内容直接退出

  todos.push({ 
    text: text, 
    done: false ,
    deadline: deadlineInput.value        // 没选日期就是空字符串 ''
  });                // 改数据
  input.value = '';                                       // 清空输入框
  render();                                               // 重画
});

/* ============================================================
   ③ 动作 D：加全部清除按钮 点击，删除所有待办
   ============================================================ */
   delAll.addEventListener('click',function(){
    todos.length = 0;

    render();

   });

   fAll.addEventListener('click', function () {
  currentFilter = 'all';
  render();
});

fActive.addEventListener('click', function () {
  currentFilter = 'active';
  render();
});

fDone.addEventListener('click', function () {
  currentFilter = 'done';
  render();
});