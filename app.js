'use strict';

const STORAGE_KEYS = {
  theme: 'fw_theme',
  tasks: 'fw_tasks',
  stats: 'fw_stats',
};

const RING_CIRCUMFERENCE = 2 * Math.PI * 70; // 439.82

const state = {
  theme: localStorage.getItem(STORAGE_KEYS.theme) || 'dark',
  mode: 'focus',
  durationSec: 25 * 60,
  remainingSec: 25 * 60,
  running: false,
  timerId: null,
  filter: 'all',
  tasks: loadJson(STORAGE_KEYS.tasks, [
    { id: 't1', title: '梳理今日核心开发任务', priority: 'high', done: false },
    { id: 't2', title: '完成一轮 25 分钟深度专注', priority: 'normal', done: false },
  ]),
  stats: loadJson(STORAGE_KEYS.stats, { completedPomodoros: 0, totalFocusMinutes: 0 }),
};

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

// 主题切换
const themeToggleBtn = document.getElementById('theme-toggle');
function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(STORAGE_KEYS.theme, theme);
  themeToggleBtn.querySelector('.theme-icon').textContent = theme === 'dark' ? '🌙' : '☀️';
  themeToggleBtn.querySelector('.theme-label').textContent = theme === 'dark' ? '暗色' : '亮色';
}

themeToggleBtn.addEventListener('click', () => {
  applyTheme(state.theme === 'dark' ? 'light' : 'dark');
});

// 计时器逻辑
const timerClockEl = document.getElementById('timer-clock');
const timerStatusEl = document.getElementById('timer-status');
const timerRingEl = document.getElementById('timer-ring-progress');
const startBtn = document.getElementById('timer-start-btn');
const resetBtn = document.getElementById('timer-reset-btn');
const completedPomodorosEl = document.getElementById('completed-pomodoros');
const totalFocusMinutesEl = document.getElementById('total-focus-minutes');

function formatClock(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function renderTimer() {
  timerClockEl.textContent = formatClock(state.remainingSec);
  const progress = state.durationSec > 0 ? 1 - state.remainingSec / state.durationSec : 0;
  timerRingEl.style.strokeDashoffset = String(RING_CIRCUMFERENCE * progress);
  startBtn.textContent = state.running ? '暂停' : state.remainingSec < state.durationSec ? '继续' : '开始专注';
  completedPomodorosEl.textContent = String(state.stats.completedPomodoros);
  totalFocusMinutesEl.textContent = `${state.stats.totalFocusMinutes} 分钟`;
}

function playChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // 忽略浏览器音频策略限制
  }
}

function stopTimer() {
  if (state.timerId) {
    clearInterval(state.timerId);
    state.timerId = null;
  }
  state.running = false;
}

function startTimer() {
  if (state.running) {
    stopTimer();
    timerStatusEl.textContent = '已暂停';
    renderTimer();
    return;
  }

  state.running = true;
  timerStatusEl.textContent = state.mode === 'focus' ? '深度专注中...' : '休息放松中...';
  renderTimer();

  state.timerId = setInterval(() => {
    if (state.remainingSec > 0) {
      state.remainingSec -= 1;
      renderTimer();
      return;
    }

    stopTimer();
    playChime();
    if (state.mode === 'focus') {
      state.stats.completedPomodoros += 1;
      state.stats.totalFocusMinutes += Math.round(state.durationSec / 60);
      saveJson(STORAGE_KEYS.stats, state.stats);
    }
    timerStatusEl.textContent = '本轮已完成！';
    state.remainingSec = state.durationSec;
    renderTimer();
  }, 1000);
}

startBtn.addEventListener('click', startTimer);
resetBtn.addEventListener('click', () => {
  stopTimer();
  state.remainingSec = state.durationSec;
  timerStatusEl.textContent = '准备就绪';
  renderTimer();
});

document.querySelectorAll('.mode-pills .pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.mode-pills .pill').forEach((b) => {
      b.classList.remove('active');
      b.setAttribute('aria-selected', 'false');
    });
    btn.classList.add('active');
    btn.setAttribute('aria-selected', 'true');
    stopTimer();
    state.mode = btn.dataset.mode;
    state.durationSec = Number(btn.dataset.minutes) * 60;
    state.remainingSec = state.durationSec;
    timerStatusEl.textContent = '准备就绪';
    renderTimer();
  });
});

// 任务管理逻辑
const taskForm = document.getElementById('task-form');
const taskInput = document.getElementById('task-input');
const taskPriority = document.getElementById('task-priority');
const taskListEl = document.getElementById('task-list');
const tasksSummaryEl = document.getElementById('tasks-summary');
const clearDoneBtn = document.getElementById('clear-done-btn');

function renderTasks() {
  const filtered = state.tasks.filter((t) => {
    if (state.filter === 'active') return !t.done;
    if (state.filter === 'done') return t.done;
    return true;
  });

  taskListEl.innerHTML = '';
  for (const task of filtered) {
    const li = document.createElement('li');
    li.className = `task-item${task.done ? ' done' : ''}`;

    const left = document.createElement('label');
    left.className = 'task-left';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = task.done;
    checkbox.addEventListener('change', () => {
      task.done = checkbox.checked;
      saveJson(STORAGE_KEYS.tasks, state.tasks);
      renderTasks();
    });

    const span = document.createElement('span');
    span.className = 'task-title';
    span.textContent = task.title;
    span.title = '双击编辑任务';
    span.addEventListener('dblclick', (e) => {
      e.preventDefault();
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'task-edit-input';
      input.value = task.title;
      input.maxLength = 120;
      const commit = () => {
        const next = input.value.trim();
        if (next) {
          task.title = next;
          saveJson(STORAGE_KEYS.tasks, state.tasks);
        }
        renderTasks();
      };
      input.addEventListener('blur', commit);
      input.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') commit();
        if (ev.key === 'Escape') renderTasks();
      });
      left.replaceChild(input, span);
      input.focus();
      input.select();
    });

    left.append(checkbox, span);

    const right = document.createElement('div');
    right.style.display = 'flex';
    right.style.alignItems = 'center';
    right.style.gap = '8px';

    const tag = document.createElement('span');
    tag.className = `priority-tag ${task.priority}`;
    tag.textContent = task.priority === 'high' ? '高优' : task.priority === 'low' ? '低优' : '普通';

    const delBtn = document.createElement('button');
    delBtn.className = 'text-btn';
    delBtn.type = 'button';
    delBtn.textContent = '删除';
    delBtn.addEventListener('click', () => {
      state.tasks = state.tasks.filter((t) => t.id !== task.id);
      saveJson(STORAGE_KEYS.tasks, state.tasks);
      renderTasks();
    });

    right.append(tag, delBtn);
    li.append(left, right);
    taskListEl.appendChild(li);
  }

  const activeCount = state.tasks.filter((t) => !t.done).length;
  tasksSummaryEl.textContent = `${activeCount} 项待办 / 共 ${state.tasks.length} 项`;
}

taskForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const title = taskInput.value.trim();
  if (!title) return;
  state.tasks.unshift({
    id: `t_${Date.now()}`,
    title,
    priority: taskPriority.value,
    done: false,
  });
  saveJson(STORAGE_KEYS.tasks, state.tasks);
  taskInput.value = '';
  renderTasks();
});

clearDoneBtn.addEventListener('click', () => {
  state.tasks = state.tasks.filter((t) => !t.done);
  saveJson(STORAGE_KEYS.tasks, state.tasks);
  renderTasks();
});

const exportMdBtn = document.getElementById('export-md-btn');
exportMdBtn.addEventListener('click', () => {
  const lines = [
    `# Focus Workbench 今日记录`,
    ``,
    `- 完成专注轮次：${state.stats.completedPomodoros}`,
    `- 累计专注时长：${state.stats.totalFocusMinutes} 分钟`,
    ``,
    `## 任务清单`,
    ...state.tasks.map((t) => `- [${t.done ? 'x' : ' '}] ${t.title} (${t.priority})`),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `focus-workbench-${new Date().toISOString().slice(0, 10)}.md`;
  a.click();
  URL.revokeObjectURL(url);
});

document.querySelectorAll('.filter-pills .pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-pills .pill').forEach((b) => {
      b.classList.remove('active');
      b.setAttribute('aria-selected', 'false');
    });
    btn.classList.add('active');
    btn.setAttribute('aria-selected', 'true');
    state.filter = btn.dataset.filter;
    renderTasks();
  });
});

// 上下文 Token 估算器（中文按 ~1.5 char/token，英文/符号按 ~4 char/token 混合估算）
const tokenTextarea = document.getElementById('token-textarea');
const contextLimitSelect = document.getElementById('context-limit-select');
const tokenCountEl = document.getElementById('token-count');
const charCountEl = document.getElementById('char-count');
const windowPercentEl = document.getElementById('window-percent');
const tokenProgressBarEl = document.getElementById('token-progress-bar');

function estimateTokens(text) {
  if (!text) return 0;
  const cjkMatches = text.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g);
  const cjkCount = cjkMatches ? cjkMatches.length : 0;
  const otherCount = text.length - cjkCount;
  return Math.ceil(cjkCount / 1.5 + otherCount / 4);
}

function updateTokenMetrics() {
  const text = tokenTextarea.value;
  const tokens = estimateTokens(text);
  const limit = Number(contextLimitSelect.value) || 1000000;
  const pct = Math.min(100, (tokens / limit) * 100);

  tokenCountEl.textContent = tokens.toLocaleString();
  charCountEl.textContent = text.length.toLocaleString();
  windowPercentEl.textContent = `${pct.toFixed(2)}%`;
  tokenProgressBarEl.style.width = `${pct}%`;
}

tokenTextarea.addEventListener('input', updateTokenMetrics);
contextLimitSelect.addEventListener('change', updateTokenMetrics);

// 全局快捷键
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    taskInput.focus();
    return;
  }
  if (e.code === 'Space' && !['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(document.activeElement?.tagName)) {
    e.preventDefault();
    startTimer();
  }
});

// 初始化
applyTheme(state.theme);
renderTimer();
renderTasks();
updateTokenMetrics();
