'use strict';
const $ = id => document.getElementById(id);

const load = (k, f) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? f;
  } catch {
    return f;
  }
};

const save = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    toast('Storage unavailable');
  }
};

let toastTimer;
function toast(s) {
  $('toast').textContent = s;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    $('toast').hidden = true;
  }, 3000);
}

const el = (tag, txt, cls) => {
  const e = document.createElement(tag);
  if (txt !== undefined) e.textContent = txt;
  if (cls) e.className = cls;
  return e;
};

const key = (d = new Date()) => {
  d = new Date(d);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const sum = a => a.reduce((n, s) => n + Number(s.minutes), 0);

let settings = {
  focus: 25,
  short: 5,
  long: 15,
  goal: 120,
  sound: true,
  tone: 'chime',
  volume: 60,
  notify: true,
  auto: false,
  theme: 'light',
  ...load('ffSettings', {})
};

let sessions = load('ffSessions', []);
let subjects = load('ffSubjects', ['Java', 'JavaScript', 'Mathematics', 'DSA', 'Other']);
let tasks = load('ffTasks', []);
let dis = load('ffDistractions', []);

if (!load('ffPaletteV2', false)) {
  settings.theme = 'light';
  save('ffPaletteV2', true);
  save('ffSettings', settings);
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

const pages = {
  studio: 'Focus studio',
  planner: 'Study planner',
  analytics: 'Analytics',
  history: 'Session history',
  notes: 'Quick notes',
  settings: 'Settings'
};

for (const [id, name] of Object.entries(pages)) {
  const b = el('button', name);
  b.dataset.page = id;
  b.onclick = () => page(id);
  $('nav').append(b);
}

function page(id) {
  document.querySelectorAll('.page').forEach(p => {
    p.hidden = p.id !== id;
  });
  document.querySelectorAll('[data-page]').forEach(b => {
    b.classList.toggle('active', b.dataset.page === id);
  });
  $('title').textContent = pages[id];
  if (id === 'settings') fillSettings();
  render();
}

function theme() {
  document.body.classList.toggle('light', settings.theme === 'light');
  document.body.classList.toggle('dark', settings.theme === 'dark');
  $('theme').textContent = settings.theme === 'dark' ? 'Light mode' : 'Dark mode';
  $('theme').setAttribute('aria-pressed', String(settings.theme === 'dark'));
}

$('theme').onclick = () => {
  settings.theme = settings.theme === 'dark' ? 'light' : 'dark';
  save('ffSettings', settings);
  theme();
};

function subjectOptions() {
  for (const id of ['subject', 'taskSubject']) {
    const old = $(id).value;
    $(id).replaceChildren(
      ...subjects.map(s => {
        const o = el('option', s);
        o.value = s;
        return o;
      })
    );
    if (subjects.includes(old)) $(id).value = old;
  }
  $('subjectList').textContent = subjects.join(' · ');
}

$('subjectForm').onsubmit = e => {
  e.preventDefault();
  const s = $('newSubject').value.trim();
  if (!s || subjects.some(x => x.toLowerCase() === s.toLowerCase())) return;
  subjects.push(s);
  save('ffSubjects', subjects);
  subjectOptions();
  $('newSubject').value = '';
  toast('Subject added');
};

let audio;

function activate() {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  } catch {}
}

function sound(tone = settings.tone, vol = settings.volume) {
  activate();
  if (!audio) return;

  const play = () => {
    if (audio.state !== 'running') return;
    const notes = tone === 'bell' ? [880, 660, 880] : tone === 'digital' ? [740, 980, 740] : [523, 659, 784];

    for (let repeat = 0; repeat < 3; repeat++) {
      notes.forEach((f, i) => {
        const t = audio.currentTime + repeat * 1.35 + i * 0.23;
        const o = audio.createOscillator();
        const g = audio.createGain();

        o.type = tone === 'digital' ? 'triangle' : 'sine';
        o.frequency.value = f;

        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0001, (vol / 100) * 0.35), t + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);

        o.connect(g);
        g.connect(audio.destination);
        o.start(t);
        o.stop(t + 0.37);
      });
    }
  };

  if (audio.state === 'suspended') {
    audio.resume().then(play).catch(() => {});
  } else {
    play();
  }
}

async function alertDone(msg) {
  if (settings.sound && settings.volume > 0) sound();
  toast(msg);
  $('hint').textContent = msg;

  if (!settings.notify) return;
  if (!('Notification' in window) || Notification.permission !== 'granted') {
    toast('Timer complete. Enable desktop notifications in Settings.');
    return;
  }

  try {
    const options = { body: msg, tag: 'focusflow-timer' };
    try {
      const n = new Notification('FocusFlow — Timer', options);
      n.onclick = () => {
        window.focus();
        n.close();
      };
      return;
    } catch {}

    if (!('serviceWorker' in navigator)) throw Error('No service worker');
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) throw Error('No registration');
    await reg.showNotification('FocusFlow — Timer', options);
  } catch {
    toast('Desktop alert blocked. Check browser and macOS notification settings.');
  }
}

$('testAlert').onclick = () => {
  activate();
  const old = { sound: settings.sound, notify: settings.notify, volume: settings.volume };
  const tone = settings.tone;

  settings.sound = $('soundSetting').checked;
  settings.notify = $('notify').checked;
  settings.volume = Number($('volume').value);
  settings.tone = $('tone').value;

  alertDone('Test alert — your timer is ready.');

  Object.assign(settings, old);
  settings.tone = tone;
};

let mode = 'focus';
let total = settings.focus * 60;
let remaining = total;
let running = false;
let deadline = 0;
let sessionSubject = '';
let cycle = sessions.length % 4;

const names = {
  focus: 'Focus session',
  short: 'Short break',
  long: 'Long break'
};

function timer() {
  const s = Math.max(0, Math.ceil(remaining));
  const mins = String(Math.floor(s / 60)).padStart(2, '0');
  const secs = String(s % 60).padStart(2, '0');

  $('clock').textContent = `${mins}:${secs}`;
  $('arc').style.strokeDashoffset = 615.752 * (1 - s / total);
  $('status').textContent = running ? 'Running' : remaining === total ? 'Ready' : 'Paused';
  $('modeLabel').textContent = names[mode];
  $('start').textContent = running ? 'Ⅱ Pause' : remaining === total ? '▶ Start' : '▶ Resume';
  $('subject').disabled = running || remaining !== total || mode !== 'focus';
  $('duration').value = Math.round(total / 60);

  document.querySelectorAll('[data-mode]').forEach(b => {
    b.classList.toggle('active', b.dataset.mode === mode);
  });
  document.title = $('clock').textContent + ' · FocusFlow';
}

function setMode(m, seconds) {
  running = false;
  mode = m;
  total = seconds ?? settings[m] * 60;
  remaining = total;
  timer();
}

function start() {
  activate();
  if (mode === 'focus' && remaining === total) {
    sessionSubject = $('subject').value;
  }
  deadline = Date.now() + remaining * 1000;
  running = true;
  timer();
}

function tick() {
  if (!running) return;
  remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));

  if (remaining === 0) {
    running = false;
    if (mode === 'focus') {
      sessions.push({
        subject: sessionSubject,
        minutes: total / 60,
        date: new Date(deadline).toISOString()
      });
      save('ffSessions', sessions);
      cycle = (cycle + 1) % 4;
      setMode(cycle === 0 ? 'long' : 'short');
      alertDone('Focus complete! Break is ready.');
      render();
      if (settings.auto) start();
    } else {
      setMode('focus');
      alertDone('Break complete. Ready to focus?');
    }
  } else {
    timer();
  }
}

setInterval(tick, 250);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) tick();
});

$('start').onclick = () => {
  if (running) {
    tick();
    if (running) {
      running = false;
      timer();
    }
  } else {
    start();
  }
};

$('reset').onclick = () => {
  setMode(mode, total);
  $('hint').textContent = 'Timer reset.';
};

$('skip').onclick = () => {
  setMode(mode === 'focus' ? 'short' : 'focus');
  toast('Mode changed; no session logged');
};

document.querySelectorAll('[data-mode]').forEach(b => {
  b.onclick = () => {
    if ((running || remaining !== total) && !confirm('Switch mode and discard current timer?')) return;
    setMode(b.dataset.mode);
  };
});

$('apply').onclick = () => {
  if (!$('duration').reportValidity()) return;
  if ((running || remaining !== total) && !confirm('Reset current timer to this duration?')) return;
  setMode(mode, Number($('duration').value) * 60);
  toast('Duration set');
};

document.querySelectorAll('[data-preset]').forEach(b => {
  b.onclick = () => {
    if ((running || remaining !== total) && !confirm('Replace current timer?')) return;
    const [f, s] = b.dataset.preset.split(',').map(Number);
    settings.focus = f;
    settings.short = s;
    save('ffSettings', settings);
    setMode('focus');
    toast('Preset applied');
  };
});

$('zen').onclick = () => {
  document.body.classList.toggle('zen');
  $('zen').textContent = document.body.classList.contains('zen') ? '↙' : '⛶';
};

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && document.body.classList.contains('zen')) {
    $('zen').click();
  }
});

function fillSettings() {
  for (const k of ['focus', 'short', 'long', 'goal']) {
    $(k + 'Setting').value = settings[k];
  }
  $('soundSetting').checked = settings.sound;
  $('autoBreak').checked = settings.auto;
  $('notify').checked = settings.notify;
  $('tone').value = settings.tone;
  $('volume').value = settings.volume;
  perm();
}

function perm() {
  $('permStatus').textContent =
    'Notification permission: ' + ('Notification' in window ? Notification.permission : 'unsupported');
}

$('permission').onclick = async () => {
  if (!('Notification' in window)) {
    toast('Notifications unsupported');
    return;
  }
  try {
    await Notification.requestPermission();
    perm();
    if (Notification.permission === 'granted') {
      $('notify').checked = true;
      settings.notify = true;
      save('ffSettings', settings);
      toast('Notifications enabled');
    } else {
      toast('Allow notifications in browser settings');
    }
  } catch {
    toast('Permission unavailable');
  }
};

$('preview').onclick = () => sound($('tone').value, Number($('volume').value));

$('settingsForm').onsubmit = e => {
  e.preventDefault();
  if ((running || remaining !== total) && !confirm('Saving preferences resets current timer. Continue?')) return;

  for (const k of ['focus', 'short', 'long', 'goal']) {
    settings[k] = Number($(k + 'Setting').value);
  }
  settings.sound = $('soundSetting').checked;
  settings.auto = $('autoBreak').checked;
  settings.notify = $('notify').checked;
  settings.tone = $('tone').value;
  settings.volume = Number($('volume').value);

  save('ffSettings', settings);
  setMode(mode);
  render();
  toast('Preferences saved');
};

$('taskForm').onsubmit = e => {
  e.preventDefault();
  const name = $('taskName').value.trim();
  if (!name) return;

  tasks.unshift({
    id: uid(),
    name,
    subject: $('taskSubject').value,
    priority: $('priority').value,
    due: $('due').value,
    done: false
  });
  save('ffTasks', tasks);
  $('taskName').value = '';
  $('due').value = '';
  render();
  toast('Task added');
};

$('filter').onchange = renderTasks;

function renderTasks() {
  const root = $('tasks');
  root.replaceChildren();
  const f = $('filter').value;

  for (const t of tasks.filter(t => f === 'all' || (f === 'done') === t.done)) {
    const row = el('div', undefined, 'item' + (t.done ? ' done' : ''));
    const check = el('input');
    check.type = 'checkbox';
    check.style.width = 'auto';
    check.checked = t.done;
    check.setAttribute('aria-label', 'Complete ' + t.name);
    check.onchange = () => {
      t.done = check.checked;
      save('ffTasks', tasks);
      renderTasks();
    };

    const text = el('div', t.name, 'grow');
    const sub = el('small', `${t.subject} · ${t.priority}${t.due ? ' · ' + t.due : ''}`);
    sub.style.display = 'block';
    text.append(sub);

    const del = el('button', '×');
    del.title = 'Delete task';
    del.onclick = () => {
      if (confirm('Delete task?')) {
        tasks = tasks.filter(x => x.id !== t.id);
        save('ffTasks', tasks);
        renderTasks();
      }
    };

    row.append(check, text, del);
    root.append(row);
  }

  if (!root.children.length) {
    root.append(el('p', 'No tasks to show.'));
  }
}

$('disForm').onsubmit = e => {
  e.preventDefault();
  dis.push({
    date: key(),
    category: $('category').value,
    reason: $('reason').value.trim()
  });
  save('ffDistractions', dis);
  $('reason').value = '';
  render();
  toast('Distraction logged');
};

$('undo').onclick = () => {
  if (dis.length) {
    dis.pop();
    save('ffDistractions', dis);
    render();
    toast('Last log removed');
  }
};

$('note').value = load('ffNotes', '');
$('note').oninput = () => save('ffNotes', $('note').value);

function render() {
  const now = new Date();
  const today = key(now);
  const t = sessions.filter(s => key(s.date) === today);
  const m = sum(t);

  // Daily Summary & Goal
  $('date').textContent = now.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'short'
  });
  $('minutes').textContent = m;
  $('count').textContent = t.length;
  $('goal').textContent = `${m} / ${settings.goal} min`;
  $('goalbar').style.width = Math.min(100, (m / settings.goal) * 100) + '%';
  $('goalHint').textContent = m >= settings.goal ? 'Goal achieved!' : `${settings.goal - m} minutes remaining`;

  // Streak Calculation
  const days = new Set(sessions.map(s => key(s.date)));
  let streak = 0;
  const d = new Date();
  if (!days.has(key(d))) d.setDate(d.getDate() - 1);
  while (days.has(key(d))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  $('streak').textContent = streak;

  // XP & Leveling
  const xp = sessions.length * 50;
  $('level').textContent = 'Level ' + (Math.floor(xp / 250) + 1);
  $('xp').textContent = (xp % 250) + ' / 250 XP';
  $('xpbar').style.width = ((xp % 250) / 250) * 100 + '%';
  $('insight').textContent =
    m >= settings.goal
      ? 'Daily goal achieved!'
      : m
      ? `${settings.goal - m} more minutes to reach your daily goal.`
      : 'Start a focus session to build your study streak.';

  // Focus Score & Distraction Count
  const dt = dis.filter(x => x.date === today).length;
  const score = Math.max(0, Math.min(100, Math.round((m / settings.goal) * 100) - dt * 5));
  $('disCount').textContent = `${dt} logged today · Focus score ${score}/100`;
  $('undo').disabled = !dis.length;

  // 7-Day Bar Chart
  const chart = $('chart');
  chart.replaceChildren();
  const vals = [];
  for (let i = 6; i >= 0; i--) {
    const dayDate = new Date();
    dayDate.setDate(dayDate.getDate() - i);
    vals.push({
      label: dayDate.toLocaleDateString('en', { weekday: 'short' }),
      m: sum(sessions.filter(s => key(s.date) === key(dayDate)))
    });
  }
  const max = Math.max(60, ...vals.map(v => v.m));
  for (const v of vals) {
    const col = el('div', undefined, 'barcol');
    const bar = el('div', undefined, 'bar');
    bar.style.height = (v.m / max) * 140 + 'px';
    col.append(el('small', v.m + 'm'), bar, el('small', v.label));
    chart.append(col);
  }

  // Subject Breakdown
  const by = new Map();
  sessions.forEach(s => by.set(s.subject, (by.get(s.subject) || 0) + s.minutes));
  $('breakdown').replaceChildren();
  for (const [s, n] of by) {
    const row = el('div', `${s} · ${n} min`);
    const track = el('div', undefined, 'track');
    const bar = el('i');
    bar.style.width = (n / sum(sessions)) * 100 + '%';
    track.append(bar);
    $('breakdown').append(row, track);
  }
  if (!by.size) $('breakdown').textContent = 'No completed sessions yet.';

  // Recent Distraction Categories
  const cats = new Map();
  dis
    .filter(x => {
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 6);
      return new Date(x.date) >= new Date(key(weekAgo)) || x.date === today;
    })
    .forEach(x => cats.set(x.category, (cats.get(x.category) || 0) + 1));

  $('disStats').replaceChildren();
  for (const [c, n] of cats) {
    $('disStats').append(el('p', `${c}: ${n}`));
  }
  if (!cats.size) $('disStats').textContent = 'No recent distractions logged.';

  // Session History
  $('historyList').replaceChildren();
  for (const s of [...sessions].reverse()) {
    $('historyList').append(el('p', `${new Date(s.date).toLocaleString()} · ${s.subject} · ${s.minutes} min`));
  }
  if (!sessions.length) $('historyList').textContent = 'No sessions yet.';

  renderTasks();
}

$('export').onclick = () => {
  const cell = v => '"' + String(v).replace(/^[=+@\-\t\r]/, "'$&").replace(/"/g, '""') + '"';
  const csv = [
    'Date,Subject,Minutes',
    ...sessions.map(s => [s.date, s.subject, s.minutes].map(cell).join(','))
  ].join('\n');

  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = el('a');
  a.href = url;
  a.download = 'focusflow.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
subjectOptions();
theme();
fillSettings();
setMode('focus');
page('studio');
