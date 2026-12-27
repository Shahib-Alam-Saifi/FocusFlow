(() => {
  const STORAGE_KEY = 'focusflow-state-v1';
  const DEFAULTS = { focus: 25, short: 5, long: 15 };
  const MODE_LABELS = { focus: 'TIME TO FOCUS', short: 'TAKE A BREATHER', long: 'A LONGER RESET' };
  const MODE_SUBTITLES = {
    focus: 'A little progress is still progress.',
    short: 'Step away. You’ve earned it.',
    long: 'Rest your mind and recharge.'
  };
  const $ = (selector) => document.querySelector(selector);
  const dom = {
    today: $('#today-label'),
    modeTabs: [...document.querySelectorAll('.mode-tab')],
    timerTime: $('#timer-time'),
    timerMode: $('#timer-mode-label'),
    timerHint: $('#timer-hint'),
    timerSubtitle: $('#timer-subtitle'),
    ring: $('#ring-progress'),
    start: $('#start-button'),
    reset: $('#reset-button'),
    sessionCount: $('#session-count'),
    focusToday: $('#focus-today'),
    sessionsToday: $('#sessions-today'),
    focusCaption: $('#focus-caption'),
    sessionsCaption: $('#sessions-caption'),
    sessionDots: $('#session-dots'),
    streakCopy: $('#streak-copy'),
    weekTotal: $('#week-total'),
    chart: $('#weekly-chart'),
    chartRange: $('#chart-range'),
    recentTotal: $('#recent-total'),
    sessionList: $('#session-list'),
    emptySessions: $('#empty-sessions'),
    dialog: $('#settings-dialog'),
    focusInput: $('#focus-duration'),
    shortInput: $('#short-duration'),
    longInput: $('#long-duration')
  };

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      const settings = { ...DEFAULTS, ...(saved.settings || {}) };
      for (const [mode, duration] of Object.entries(DEFAULTS)) {
        const value = Number(settings[mode]);
        settings[mode] = Number.isInteger(value) ? Math.min(mode === 'focus' ? 120 : mode === 'short' ? 30 : 60, Math.max(1, value)) : duration;
      }
      const sessions = Array.isArray(saved.sessions)
        ? saved.sessions
          .filter((session) => session && Number.isFinite(session.duration) && session.duration > 0 && typeof session.date === 'string')
          .slice(0, 500)
          .map((session) => ({
            ...session,
            duration: Math.max(1, Math.floor(session.duration)),
            type: ['focus', 'short', 'long'].includes(session.type) ? session.type : 'focus'
          }))
        : [];
      const mode = ['focus', 'short', 'long'].includes(saved.mode) ? saved.mode : 'focus';
      const seconds = Number.isFinite(saved.remaining) ? Math.min(settings[mode] * 60, Math.max(0, saved.remaining)) : settings[mode] * 60;
      const activeDuration = Number.isInteger(saved.activeDuration) && saved.activeDuration > 0
        ? Math.min(mode === 'focus' ? 120 : mode === 'short' ? 30 : 60, saved.activeDuration)
        : settings[mode];
      return {
        settings,
        sessions,
        mode,
        activeDuration,
        remaining: seconds,
        running: Boolean(saved.running && Number.isFinite(saved.endsAt)),
        endsAt: Number.isFinite(saved.endsAt) ? saved.endsAt : null
      };
    } catch {
      return { settings: { ...DEFAULTS }, sessions: [], mode: 'focus', activeDuration: DEFAULTS.focus, remaining: DEFAULTS.focus * 60, running: false, endsAt: null };
    }
  }

  const state = loadState();

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // The timer remains usable when browser storage is unavailable.
    }
  }

  function currentSeconds() {
    return state.running ? Math.max(0, Math.ceil((state.endsAt - Date.now()) / 1000)) : state.remaining;
  }

  function formatTime(seconds) {
    const safeSeconds = Math.max(0, Math.floor(seconds));
    return `${String(Math.floor(safeSeconds / 60)).padStart(2, '0')}:${String(safeSeconds % 60).padStart(2, '0')}`;
  }

  function updateTimer() {
    const seconds = currentSeconds();
    const total = state.activeDuration * 60;
    const ratio = total > 0 ? seconds / total : 0;
    dom.timerTime.textContent = formatTime(seconds);
    dom.timerMode.textContent = MODE_LABELS[state.mode];
    dom.timerSubtitle.textContent = MODE_SUBTITLES[state.mode];
    dom.timerHint.textContent = state.running ? 'YOU’RE IN THE FLOW' : 'READY WHEN YOU ARE';
    dom.ring.style.strokeDashoffset = String(747.7 * (1 - ratio));
    dom.ring.style.stroke = state.mode === 'focus' ? 'var(--purple)' : '#56b98c';
    dom.modeTabs.forEach((button) => {
      const active = button.dataset.mode === state.mode;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
    });
    const completedToday = focusSessionsToday().length;
    dom.sessionCount.textContent = `SESSION ${String((completedToday % 4) + 1).padStart(2, '0')}`;
    dom.start.querySelector('span').textContent = state.running ? 'Pause timer' : 'Start focus';
    dom.start.querySelector('svg').innerHTML = state.running
      ? '<path d="M5.5 4.5h3.2v11H5.5zm5.8 0h3.2v11h-3.2z"/>'
      : '<path d="M6.5 4.5v11l9-5.5-9-5.5Z"/>';
  }

  function dayKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function sessionsToday() {
    const today = dayKey(new Date());
    return state.sessions.filter((session) => session.date === today);
  }

  function focusSessionsToday() {
    return sessionsToday().filter((session) => session.type === 'focus');
  }

  function renderStats() {
    const todaySessions = focusSessionsToday();
    const todayMinutes = todaySessions.reduce((sum, session) => sum + session.duration, 0);
    dom.focusToday.textContent = String(todayMinutes);
    dom.sessionsToday.textContent = String(todaySessions.length);
    dom.focusCaption.textContent = todayMinutes ? `${Math.floor(todayMinutes / 60)}h ${todayMinutes % 60}m of focus` : 'Every minute counts';
    dom.sessionsCaption.textContent = todaySessions.length ? `${todaySessions.length} focus ${todaySessions.length === 1 ? 'session' : 'sessions'} completed` : 'Your first one is waiting';
    dom.sessionDots.innerHTML = Array.from({ length: 4 }, (_, index) => `<i class="${index < Math.min(todaySessions.length, 4) ? 'filled' : ''}"></i>`).join('');
    dom.streakCopy.textContent = todaySessions.length
      ? `You showed up today. Keep that good thing going.`
      : 'Show up today, your future self says thanks.';
    renderWeek();
    renderRecent();
  }

  function renderWeek() {
    const today = new Date();
    const mondayOffset = (today.getDay() + 6) % 7;
    const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - mondayOffset);
    const days = Array.from({ length: 7 }, (_, index) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index));
    const dailyMinutes = days.map((day) => state.sessions
      .filter((session) => session.date === dayKey(day) && session.type === 'focus')
      .reduce((sum, session) => sum + session.duration, 0));
    const max = Math.max(...dailyMinutes, 60);
    const total = dailyMinutes.reduce((sum, minutes) => sum + minutes, 0);
    dom.weekTotal.textContent = String(total);
    dom.chartRange.textContent = `${days[0].toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${days[6].toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
    dom.chart.innerHTML = days.map((day, index) => {
      const height = dailyMinutes[index] ? Math.max(6, (dailyMinutes[index] / max) * 100) : 3;
      const isToday = dayKey(day) === dayKey(today);
      const label = day.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2);
      return `<div class="chart-day ${isToday ? 'today' : ''}" title="${label}: ${dailyMinutes[index]} focus minutes"><div class="chart-bar-track"><div class="chart-bar" style="height:${height}%"></div></div><span>${label}</span></div>`;
    }).join('');
  }

  function renderRecent() {
    const recent = state.sessions.slice(0, 5);
    dom.recentTotal.textContent = `${state.sessions.length} TOTAL`;
    dom.emptySessions.hidden = recent.length > 0;
    dom.sessionList.innerHTML = recent.map((session) => {
      const date = new Date(`${session.date}T${session.time || '00:00'}`);
      const timeText = Number.isNaN(date.getTime())
        ? 'Completed focus'
        : `${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · ${date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
      const labels = { focus: 'Focus session', short: 'Short break', long: 'Long break' };
      const icon = session.type === 'focus' ? '✦' : '↗';
      return `<div class="session-row"><span class="session-row-icon" aria-hidden="true">${icon}</span><div><p class="session-row-title">${labels[session.type] || labels.focus}</p><p class="session-row-time">${timeText}</p></div><span class="session-row-duration">${session.duration} min</span></div>`;
    }).join('');
  }

  function startTimer() {
    if (state.running) {
      state.remaining = currentSeconds();
      state.running = false;
      state.endsAt = null;
    } else {
      if (state.remaining <= 0) {
        state.activeDuration = state.settings[state.mode];
        state.remaining = state.activeDuration * 60;
      }
      state.endsAt = Date.now() + state.remaining * 1000;
      state.running = true;
    }
    persist();
    updateTimer();
  }

  function finishTimer() {
    state.remaining = 0;
    state.running = false;
    state.endsAt = null;
    const completedMode = state.mode;
    const now = new Date();
    state.sessions.unshift({
      date: dayKey(now),
      time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
      duration: state.activeDuration,
      type: completedMode
    });
    state.sessions = state.sessions.slice(0, 500);
    state.mode = completedMode === 'focus'
      ? (focusSessionsToday().length % 4 === 0 ? 'long' : 'short')
      : 'focus';
    state.activeDuration = state.settings[state.mode];
    state.remaining = state.settings[state.mode] * 60;
    persist();
    updateTimer();
    renderStats();
  }

  function selectMode(mode) {
    if (state.running || !['focus', 'short', 'long'].includes(mode)) return;
    state.mode = mode;
    state.activeDuration = state.settings[mode];
    state.remaining = state.settings[mode] * 60;
    persist();
    updateTimer();
  }

  function openSettings() {
    dom.focusInput.value = String(state.settings.focus);
    dom.shortInput.value = String(state.settings.short);
    dom.longInput.value = String(state.settings.long);
    dom.dialog.showModal();
  }

  function saveSettings() {
    if (!$('#settings-form').reportValidity()) return;
    state.settings = {
      focus: Number(dom.focusInput.value),
      short: Number(dom.shortInput.value),
      long: Number(dom.longInput.value)
    };
    if (!state.running) {
      state.activeDuration = state.settings[state.mode];
      state.remaining = state.activeDuration * 60;
    }
    persist();
    updateTimer();
    dom.dialog.close();
  }

  dom.today.textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  dom.start.addEventListener('click', startTimer);
  dom.reset.addEventListener('click', () => {
    state.running = false;
    state.endsAt = null;
    state.activeDuration = state.settings[state.mode];
    state.remaining = state.activeDuration * 60;
    persist();
    updateTimer();
  });
  dom.modeTabs.forEach((button) => button.addEventListener('click', () => selectMode(button.dataset.mode)));
  $('#settings-open').addEventListener('click', openSettings);
  $('#save-settings').addEventListener('click', saveSettings);
  $('#settings-form').addEventListener('submit', (event) => {
    if (event.submitter?.value !== 'cancel') event.preventDefault();
  });

  if (state.running) {
    if (currentSeconds() === 0) finishTimer();
    else {
      state.remaining = currentSeconds();
      state.endsAt = Date.now() + state.remaining * 1000;
      persist();
    }
  }
  updateTimer();
  renderStats();
  window.setInterval(() => {
    if (state.running && currentSeconds() === 0) finishTimer();
    else if (state.running) updateTimer();
  }, 250);
})();
