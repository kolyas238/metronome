'use strict';

(() => {
  const BPM_MIN = 30;
  const BPM_MAX = 240;
  const TICK_MS = 25;
  const LOOKAHEAD_S = 0.2;
  // Запас для fallback-таймера: в фоновой вкладке setInterval троттлится до ~1 с.
  const LOOKAHEAD_HIDDEN_S = 1.5;
  const TAP_RESET_MS = 2000;
  const TAP_MAX = 8;
  const SEVEN_DEFAULT = [true, false, false, true, false, true, false];
  const GROUPINGS = {
    '322': [0, 3, 5],
    '223': [0, 2, 4],
    '232': [0, 2, 5],
  };
  const LS_SESSION = 'metronome.practice.session';
  const LS_TOTAL = 'metronome.practice.total';
  const SAVE_EVERY_MS = 5000;
  const UI_EVERY_MS = 500;
  const TOAST_MS = 5000;

  const bpmDisplay = document.getElementById('bpmDisplay');
  const pulseRing = document.getElementById('pulseRing');
  const beatsEl = document.getElementById('beats');
  const slider = document.getElementById('bpmSlider');
  const numberField = document.getElementById('bpmNumber');
  const meterSelect = document.getElementById('meter');
  const accentPreset = document.getElementById('accentPreset');
  const groupingsEl = document.getElementById('groupings');
  const groupBtns = {
    '322': document.getElementById('group322'),
    '223': document.getElementById('group223'),
    '232': document.getElementById('group232'),
  };
  const practiceTimeEl = document.getElementById('practiceTime');
  const totalTimeEl = document.getElementById('totalTime');
  const resetBtn = document.getElementById('resetSession');
  const toastEl = document.getElementById('toast');
  const toastTextEl = document.getElementById('toastText');
  const toastUndoBtn = document.getElementById('toastUndo');
  const startBtn = document.getElementById('startBtn');
  const tapBtn = document.getElementById('tapBtn');

  let bpm = 120;
  let beatsPerMeasure = 4;
  let accents = [true, false, false, false];
  let running = false;

  let ctx = null;
  let master = null;
  let nextNoteTime = 0;
  let nextBeat = 0;
  const activeClicks = [];
  const visualQueue = [];
  let dots = [];

  let worker = null;
  let workerFailed = false;
  let fallbackTimer = null;
  let taps = [];

  let sessionMs = lsGet(LS_SESSION);
  let totalMs = lsGet(LS_TOTAL);
  let playStartedAt = null;
  let saveTimer = null;
  let toastTimer = null;
  let undoFn = null;

  const WORKER_SOURCE =
    'let id=null;onmessage=function(e){if(e.data==="start"){if(id===null){id=setInterval(function(){postMessage("tick")},' +
    TICK_MS +
    ')}}else if(e.data==="stop"){if(id!==null){clearInterval(id);id=null}}};';

  function ensureAudio() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
  }

  function scheduleClick(beat, time) {
    const accent = Boolean(accents[beat]);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const peak = accent ? 1.0 : 0.6;
    const dur = accent ? 0.05 : 0.04;

    osc.type = 'sine';
    osc.frequency.value = accent ? 1500 : 1000;
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(gain);
    gain.connect(master);
    osc.start(time);
    osc.stop(time + dur + 0.02);

    const rec = { osc, gain };
    activeClicks.push(rec);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
      const i = activeClicks.indexOf(rec);
      if (i !== -1) activeClicks.splice(i, 1);
    };

    visualQueue.push({ beat, time, accent });
  }

  function scheduler() {
    if (!running || !ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    const now = ctx.currentTime;
    // В фоне rAF не работает: чистим устаревшие визуальные события, чтобы очередь не росла.
    // Запас 0.1 с, чтобы не отобрать событие у кадра rAF, который вот-вот его отрендерит.
    while (visualQueue.length && visualQueue[0].time < now - 0.1) visualQueue.shift();
    const horizon = now + (document.hidden && !worker ? LOOKAHEAD_HIDDEN_S : LOOKAHEAD_S);
    while (nextNoteTime < horizon) {
      scheduleClick(nextBeat, nextNoteTime);
      nextNoteTime += 60 / bpm;
      nextBeat = (nextBeat + 1) % beatsPerMeasure;
    }
  }

  function startTimer() {
    if (!workerFailed) {
      if (!worker) {
        try {
          const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }));
          worker = new Worker(url);
          worker.onmessage = scheduler;
        } catch (err) {
          worker = null;
          workerFailed = true;
        }
      }
      if (worker) {
        worker.postMessage('start');
        return;
      }
    }
    fallbackTimer = setInterval(scheduler, TICK_MS);
  }

  function stopTimer() {
    if (worker) worker.postMessage('stop');
    if (fallbackTimer !== null) {
      clearInterval(fallbackTimer);
      fallbackTimer = null;
    }
  }

  function renderBeat(beat, accent) {
    for (let i = 0; i < dots.length; i++) {
      dots[i].classList.toggle('active', i === beat);
    }
    pulseRing.classList.remove('pulse', 'pulse-accent');
    void pulseRing.offsetWidth;
    pulseRing.classList.add(accent ? 'pulse-accent' : 'pulse');
  }

  function visualLoop() {
    if (!running) return;
    const now = ctx.currentTime;
    let due = null;
    while (visualQueue.length && visualQueue[0].time <= now) {
      due = visualQueue.shift();
    }
    if (due) renderBeat(due.beat, due.accent);
    requestAnimationFrame(visualLoop);
  }

  async function start() {
    ensureAudio();
    try { await ctx.resume(); } catch (err) { /* контекст может быть недоступен */ }
    if (running) return;
    running = true;
    timerOnPlay();
    nextBeat = 0;
    visualQueue.length = 0;
    nextNoteTime = ctx.currentTime + 0.06;
    startTimer();
    scheduler();
    requestAnimationFrame(visualLoop);
    updateTransport();
  }

  function stop() {
    running = false;
    timerOnStop();
    stopTimer();
    if (ctx) {
      const now = ctx.currentTime;
      for (const { osc, gain } of activeClicks) {
        try {
          gain.gain.cancelScheduledValues(now);
          gain.gain.setTargetAtTime(0, now, 0.005);
          osc.stop(now + 0.03);
        } catch (err) { /* узел уже остановлен */ }
      }
    }
    activeClicks.length = 0;
    visualQueue.length = 0;
    for (const d of dots) d.classList.remove('active');
    pulseRing.classList.remove('pulse', 'pulse-accent');
    updateTransport();
  }

  function toggle() {
    if (running) stop();
    else start();
  }

  function updateTransport() {
    startBtn.textContent = running ? 'Стоп' : 'Старт';
    startBtn.classList.toggle('running', running);
    startBtn.setAttribute('aria-pressed', String(running));
  }

  function applyBpm(value, writeField) {
    bpm = Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(value)));
    slider.value = String(bpm);
    bpmDisplay.textContent = String(bpm);
    if (writeField) numberField.value = String(bpm);
  }

  function syncDots() {
    for (let i = 0; i < dots.length; i++) {
      dots[i].classList.toggle('accent', accents[i]);
      dots[i].setAttribute('aria-pressed', String(accents[i]));
      dots[i].setAttribute('aria-label', 'Доля ' + (i + 1) + (accents[i] ? ', акцент' : ''));
    }
  }

  function buildBeats() {
    beatsEl.textContent = '';
    dots = [];
    for (let i = 0; i < beatsPerMeasure; i++) {
      const d = document.createElement('button');
      d.type = 'button';
      d.className = 'beat';
      d.addEventListener('click', () => toggleAccent(i));
      beatsEl.appendChild(d);
      dots.push(d);
    }
    syncDots();
  }

  function toggleAccent(i) {
    accents[i] = !accents[i];
    accentPreset.value = 'custom';
    syncDots();
  }

  function applyAccentPreset(preset) {
    if (preset !== 'custom') {
      accents = accents.map((_, i) => preset === 'all' || (preset === 'first' && i === 0));
    }
    syncDots();
  }

  function applyGrouping(key) {
    const idxs = GROUPINGS[key];
    accents = accents.map((_, i) => idxs.includes(i));
    accentPreset.value = 'custom';
    syncDots();
  }

  function updateGroupings() {
    groupingsEl.hidden = beatsPerMeasure !== 7;
  }

  function tapTempo() {
    const now = performance.now();
    if (taps.length && now - taps[taps.length - 1] > TAP_RESET_MS) taps = [];
    taps.push(now);
    if (taps.length > TAP_MAX) taps.shift();
    if (taps.length >= 2) {
      let sum = 0;
      for (let i = 1; i < taps.length; i++) sum += taps[i] - taps[i - 1];
      const avg = sum / (taps.length - 1);
      if (avg > 0) applyBpm(Math.round(60000 / avg), true);
    }
    tapBtn.classList.remove('flash');
    void tapBtn.offsetWidth;
    tapBtn.classList.add('flash');
  }

  function lsGet(key) {
    try { return Number(localStorage.getItem(key)) || 0; } catch (err) { return 0; }
  }

  function lsSet(key, value) {
    try { localStorage.setItem(key, String(value)); } catch (err) { /* хранилище может быть недоступно */ }
  }

  function elapsedNow() {
    return playStartedAt === null ? 0 : Date.now() - playStartedAt;
  }

  function persistPractice() {
    const e = elapsedNow();
    lsSet(LS_SESSION, sessionMs + e);
    lsSet(LS_TOTAL, totalMs + e);
  }

  function formatTime(ms) {
    const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    const mm = String(m).padStart(2, '0');
    const ss = String(sec).padStart(2, '0');
    return h > 0 ? h + ':' + mm + ':' + ss : mm + ':' + ss;
  }

  function renderPractice() {
    const e = elapsedNow();
    practiceTimeEl.textContent = formatTime(sessionMs + e);
    totalTimeEl.textContent = formatTime(totalMs + e);
  }

  function timerOnPlay() {
    playStartedAt = Date.now();
    if (saveTimer === null) saveTimer = setInterval(persistPractice, SAVE_EVERY_MS);
  }

  function timerOnStop() {
    const e = elapsedNow();
    sessionMs += e;
    totalMs += e;
    playStartedAt = null;
    if (saveTimer !== null) {
      clearInterval(saveTimer);
      saveTimer = null;
    }
    persistPractice();
    renderPractice();
  }

  function hideToast() {
    toastEl.hidden = true;
    undoFn = null;
    if (toastTimer !== null) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
  }

  function showToast(text, onUndo) {
    toastTextEl.textContent = text;
    undoFn = onUndo;
    toastEl.hidden = false;
    if (toastTimer !== null) clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, TOAST_MS);
  }

  function resetSession() {
    const prev = sessionMs + elapsedNow();
    if (playStartedAt !== null) {
      totalMs += elapsedNow();
      playStartedAt = Date.now();
    }
    sessionMs = 0;
    persistPractice();
    renderPractice();
    showToast('Сессия сброшена', () => {
      sessionMs = prev;
      persistPractice();
      renderPractice();
    });
  }

  startBtn.addEventListener('click', toggle);
  tapBtn.addEventListener('click', tapTempo);

  slider.addEventListener('input', () => applyBpm(Number(slider.value), true));

  numberField.addEventListener('input', () => {
    const v = parseInt(numberField.value, 10);
    if (Number.isFinite(v) && v >= BPM_MIN && v <= BPM_MAX) applyBpm(v, false);
  });
  numberField.addEventListener('change', () => {
    const v = parseInt(numberField.value, 10);
    applyBpm(Number.isFinite(v) ? v : bpm, true);
  });

  meterSelect.addEventListener('change', () => {
    beatsPerMeasure = Number(meterSelect.value);
    nextBeat = 0;
    accents = Array.from({ length: beatsPerMeasure }, (_, i) => Boolean(accents[i]));
    if (beatsPerMeasure === 7 && accentPreset.value === 'first') {
      accents = SEVEN_DEFAULT.slice();
      accentPreset.value = 'custom';
    } else {
      applyAccentPreset(accentPreset.value);
    }
    buildBeats();
    updateGroupings();
  });

  accentPreset.addEventListener('change', () => applyAccentPreset(accentPreset.value));

  Object.keys(groupBtns).forEach((key) => {
    groupBtns[key].addEventListener('click', () => applyGrouping(key));
  });

  resetBtn.addEventListener('click', resetSession);
  toastUndoBtn.addEventListener('click', () => {
    if (undoFn) undoFn();
    hideToast();
  });
  window.addEventListener('pagehide', persistPractice);
  window.addEventListener('beforeunload', persistPractice);

  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || e.repeat) return;
    const t = e.target;
    if (t && (t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
    e.preventDefault();
    toggle();
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && running) scheduler();
  });

  buildBeats();
  updateGroupings();
  applyBpm(bpm, true);
  updateTransport();
  renderPractice();
  setInterval(renderPractice, UI_EVERY_MS);
})();