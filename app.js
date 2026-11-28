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
  const VOICES = {
    click: {
      attack: 0.002,
      accent: { f: 1500, gain: 1.0, dur: 0.05 },
      beat: { f: 1000, gain: 0.6, dur: 0.04 },
      sub: { f: 800, gain: 0.3, dur: 0.03 },
    },
    beep: {
      attack: 0.005,
      accent: { f: 1320, gain: 0.5, dur: 0.09 },
      beat: { f: 880, gain: 0.32, dur: 0.07 },
      sub: { f: 660, gain: 0.18, dur: 0.05 },
    },
    wood: {
      attack: 0.002,
      accent: { f: 1050, gain: 0.8, dur: 0.06 },
      beat: { f: 800, gain: 0.5, dur: 0.05 },
      sub: { f: 620, gain: 0.28, dur: 0.04 },
    },
    cowbell: {
      attack: 0.002,
      accent: { f: 800, gain: 0.55, dur: 0.3 },
      beat: { f: 640, gain: 0.35, dur: 0.22 },
      sub: { f: 520, gain: 0.2, dur: 0.16 },
    },
  };
  const VOICE_ORDER = ['click', 'beep', 'wood', 'cowbell'];
  const LS_SESSION = 'metronome.practice.session';
  const LS_TOTAL = 'metronome.practice.total';
  const LS_AUTO = 'metronome.auto';
  const LS_SOUND = 'metronome.sound';
  const VOL_DEFAULT = 80;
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
  const voiceBtns = {
    click: document.getElementById('voiceClick'),
    beep: document.getElementById('voiceBeep'),
    wood: document.getElementById('voiceWood'),
    cowbell: document.getElementById('voiceCowbell'),
  };
  const practiceTimeEl = document.getElementById('practiceTime');
  const totalTimeEl = document.getElementById('totalTime');
  const resetBtn = document.getElementById('resetSession');
  const toastEl = document.getElementById('toast');
  const toastTextEl = document.getElementById('toastText');
  const toastUndoBtn = document.getElementById('toastUndo');
  const autoToggleEl = document.getElementById('autoToggle');
  const autoFieldsEl = document.getElementById('autoFields');
  const autoNField = document.getElementById('autoN');
  const autoMField = document.getElementById('autoM');
  const autoCapField = document.getElementById('autoCap');
  const autoStatusEl = document.getElementById('autoStatus');
  const autoBadgeEl = document.getElementById('autoBadge');
  const autoProgressEl = document.getElementById('autoProgress');
  const startBtn = document.getElementById('startBtn');
  const tapBtn = document.getElementById('tapBtn');
  const muteBtn = document.getElementById('muteBtn');
  const muteIconOn = document.getElementById('muteIconOn');
  const muteIconOff = document.getElementById('muteIconOff');
  const volSlider = document.getElementById('volSlider');
  const volValue = document.getElementById('volValue');
  const resetSettingsBtn = document.getElementById('resetSettings');

  let bpm = 120;
  let beatsPerMeasure = 4;
  let accents = [true, false, false, false];
  let running = false;
  let volume = VOL_DEFAULT;
  let muted = false;
  let voice = 'click';

  let ctx = null;
  let master = null;
  let noiseBuffer = null;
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

  let autoEnabled = false;
  let autoMinutes = 2;
  let autoStep = 5;
  let autoCap = 240;
  let autoElapsedMs = 0;
  let autoSegmentStart = null;
  let autoCapReached = false;

  const WORKER_SOURCE =
    'let id=null;onmessage=function(e){if(e.data==="start"){if(id===null){id=setInterval(function(){postMessage("tick")},' +
    TICK_MS +
    ')}}else if(e.data==="stop"){if(id!==null){clearInterval(id);id=null}}};';

  function ensureAudio() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : volume / 100;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
  }

  function getNoiseBuffer() {
    if (!noiseBuffer) {
      const len = Math.floor(ctx.sampleRate * 0.1);
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    return noiseBuffer;
  }

  function playVoice(id, kind, time) {
    let v = VOICES[id] || VOICES.click;
    let p = v[kind] || v.beat;
    if (syncMode !== 'off') {
      // Синк-тембр: хост 1000 Гц, ведомый — свой тон; акцент вдвое громче обычного.
      id = 'click';
      v = { attack: 0.002 };
      p = { f: syncMode === 'host' ? HOST_SYNC_F : ownTone, gain: kind === 'accent' ? 0.7 : 0.35, dur: 0.05 };
    }
    const stopAt = time + p.dur + 0.02;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(p.gain, time + v.attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + p.dur);
    gain.connect(master);
    const sources = [];
    const nodes = [gain];

    if (id === 'cowbell') {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = p.f * 2;
      bp.Q.value = 1.5;
      bp.connect(gain);
      nodes.push(bp);
      for (const ratio of [1, 1.48]) {
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.value = p.f * ratio;
        osc.connect(bp);
        osc.start(time);
        osc.stop(stopAt);
        sources.push(osc);
        nodes.push(osc);
      }
    } else {
      const osc = ctx.createOscillator();
      osc.type = id === 'beep' ? 'square' : id === 'wood' ? 'triangle' : 'sine';
      if (id === 'wood') {
        osc.frequency.setValueAtTime(p.f * 1.7, time);
        osc.frequency.exponentialRampToValueAtTime(p.f, time + 0.025);
      } else {
        osc.frequency.value = p.f;
      }
      osc.connect(gain);
      osc.start(time);
      osc.stop(stopAt);
      sources.push(osc);
      nodes.push(osc);

      if (id === 'wood') {
        const noise = ctx.createBufferSource();
        noise.buffer = getNoiseBuffer();
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = p.f * 2.4;
        bp.Q.value = 1.2;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0, time);
        ng.gain.linearRampToValueAtTime(p.gain * 0.25, time + 0.001);
        ng.gain.exponentialRampToValueAtTime(0.0001, time + 0.025);
        noise.connect(bp);
        bp.connect(ng);
        ng.connect(master);
        noise.start(time);
        noise.stop(time + 0.03);
        sources.push(noise);
        nodes.push(bp, ng, noise);
      }
    }

    const rec = { sources, gain, nodes };
    activeClicks.push(rec);
    sources[0].onended = () => {
      for (const n of nodes) n.disconnect();
      const i = activeClicks.indexOf(rec);
      if (i !== -1) activeClicks.splice(i, 1);
    };
  }

  function scheduleClick(beat, time) {
    const accent = Boolean(accents[beat]);
    playVoice(voice, accent ? 'accent' : 'beat', time);
    visualQueue.push({ beat, time, accent });
    if (synth && syncMode === 'follow' && syncLocked) {
      // Тестовый хук: свой onset имитирует микрофон, услышавший собственный удар.
      const delay = Math.max(0, (time - ctx.currentTime) * 1000);
      setTimeout(() => handleOnset('own', time + SYNTH_OWN_DELAY, 0.5), delay);
    }
  }

  function scheduler() {
    if (!running || !ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    const now = ctx.currentTime;
    // В фоне rAF не работает: чистим устаревшие визуальные события, чтобы очередь не росла.
    // Запас 0.1 с, чтобы не отобрать событие у кадра rAF, который вот-вот его отрендерит.
    while (visualQueue.length && visualQueue[0].time < now - 0.1) visualQueue.shift();
    if (syncMode === 'follow' && syncLocked && running && lastHostT !== null && now - lastHostT > 2 * 60 / bpm) {
      hostSilent = true;
      running = false;
      timerOnStop();
      stopTimer();
      cancelPendingClicks();
      for (const d of dots) d.classList.remove('active');
      updateTransport();
      setSyncStatus('хост молчит', 'warn');
      return;
    }
    const horizon = now + (document.hidden && !worker ? LOOKAHEAD_HIDDEN_S : LOOKAHEAD_S);
    while (nextNoteTime < horizon) {
      scheduleClick(nextBeat, nextNoteTime);
      nextNoteTime += 60 / bpm;
      nextBeat = (nextBeat + 1) % beatsPerMeasure;
    }
    autoTick();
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

  function cancelPendingClicks() {
    if (ctx) {
      const now = ctx.currentTime;
      for (const { sources, gain } of activeClicks) {
        try {
          gain.gain.cancelScheduledValues(now);
          gain.gain.setTargetAtTime(0, now, 0.005);
        } catch (err) { /* узел уже остановлен */ }
        for (const s of sources) {
          try { s.stop(now + 0.03); } catch (err) { /* источник уже остановлен */ }
        }
      }
    }
    activeClicks.length = 0;
    visualQueue.length = 0;
  }

  function stop() {
    running = false;
    timerOnStop();
    stopTimer();
    cancelPendingClicks();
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

  function followLocked() {
    return syncMode === 'follow' && syncLocked;
  }

  function syncDots() {
    for (let i = 0; i < dots.length; i++) {
      dots[i].classList.toggle('accent', accents[i]);
      dots[i].setAttribute('aria-pressed', String(accents[i]));
      dots[i].setAttribute('aria-label', 'Доля ' + (i + 1) + (accents[i] ? ', акцент' : ''));
      dots[i].disabled = followLocked();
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
      if (avg > 0) manualBpm(Math.round(60000 / avg), true);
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
    autoSegmentStart = playStartedAt;
    if (saveTimer === null) saveTimer = setInterval(persistPractice, SAVE_EVERY_MS);
    renderAuto();
  }

  function timerOnStop() {
    const e = elapsedNow();
    sessionMs += e;
    totalMs += e;
    playStartedAt = null;
    if (autoSegmentStart !== null) {
      autoElapsedMs += Date.now() - autoSegmentStart;
      autoSegmentStart = null;
    }
    if (saveTimer !== null) {
      clearInterval(saveTimer);
      saveTimer = null;
    }
    persistPractice();
    renderPractice();
    renderAuto();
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
    toastUndoBtn.hidden = !onUndo;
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

  function clampNum(value, min, max, fallback) {
    const x = Number(value);
    return Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : fallback;
  }

  function masterTarget() {
    return muted ? 0 : volume / 100;
  }

  function applyMasterGain() {
    if (master) master.gain.setTargetAtTime(masterTarget(), ctx.currentTime, 0.02);
  }

  function renderVolume() {
    volSlider.value = String(volume);
    volValue.textContent = volume + '%';
  }

  function updateMuteUI() {
    muteBtn.setAttribute('aria-pressed', String(muted));
    muteBtn.setAttribute('aria-label', muted ? 'Включить звук' : 'Выключить звук');
    muteIconOn.hidden = muted;
    muteIconOff.hidden = !muted;
  }

  function setVolume(value) {
    volume = Math.round(clampNum(value, 0, 100, VOL_DEFAULT));
    if (muted) {
      muted = false;
      updateMuteUI();
    }
    renderVolume();
    applyMasterGain();
    persistSound();
  }

  function toggleMute() {
    muted = !muted;
    updateMuteUI();
    applyMasterGain();
    persistSound();
  }

  function updateVoiceUI() {
    for (const key of VOICE_ORDER) {
      voiceBtns[key].setAttribute('aria-pressed', String(key === voice));
    }
  }

  function setVoice(id, preview) {
    if (!VOICES[id]) return;
    voice = id;
    updateVoiceUI();
    persistSound();
    if (preview && !muted) {
      ensureAudio();
      playVoice(voice, 'accent', ctx.currentTime + 0.01);
    }
  }

  function loadSound() {
    try {
      const raw = JSON.parse(localStorage.getItem(LS_SOUND) || '{}');
      volume = Math.round(clampNum(raw.volume, 0, 100, VOL_DEFAULT));
      muted = Boolean(raw.muted);
      voice = VOICES[raw.voice] ? raw.voice : 'click';
    } catch (err) { /* останутся дефолты */ }
  }

  function persistSound() {
    lsSet(LS_SOUND, JSON.stringify({ volume, muted, voice }));
  }

  function resetSettings() {
    if (syncMode === 'follow') {
      setVolume(VOL_DEFAULT);
      voice = 'click';
      updateVoiceUI();
      persistSound();
      showToast('Личные настройки сброшены', null);
      return;
    }
    manualBpm(120, true);
    meterSelect.value = '4';
    beatsPerMeasure = 4;
    nextBeat = 0;
    accents = [true, false, false, false];
    accentPreset.value = 'first';
    buildBeats();
    updateGroupings();
    setVolume(VOL_DEFAULT);
    voice = 'click';
    updateVoiceUI();
    autoEnabled = false;
    autoMinutes = 2;
    autoStep = 5;
    autoCap = 240;
    autoCapReached = false;
    autoToggleEl.checked = false;
    autoNField.value = '2';
    autoMField.value = '5';
    autoCapField.value = '240';
    resetAutoCountdown();
    persistAuto();
    renderAuto();
    persistSound();
    showToast('Настройки сброшены', null);
  }

  function loadAuto() {
    try {
      const raw = JSON.parse(localStorage.getItem(LS_AUTO) || '{}');
      autoEnabled = Boolean(raw.enabled);
      autoMinutes = clampNum(raw.n, 0.5, 60, 2);
      autoStep = Math.round(clampNum(raw.m, 1, 20, 5));
      autoCap = Math.round(clampNum(raw.cap, 30, 240, 240));
    } catch (err) { /* останутся дефолты */ }
  }

  function persistAuto() {
    lsSet(LS_AUTO, JSON.stringify({ enabled: autoEnabled, n: autoMinutes, m: autoStep, cap: autoCap }));
  }

  function autoElapsed() {
    return autoElapsedMs + (autoSegmentStart === null ? 0 : Date.now() - autoSegmentStart);
  }

  function resetAutoCountdown() {
    autoElapsedMs = 0;
    autoSegmentStart = running ? Date.now() : null;
  }

  function onManualBpmChange() {
    resetAutoCountdown();
    if (bpm < autoCap) autoCapReached = false;
    renderAuto();
  }

  function manualBpm(value, writeField) {
    const prev = bpm;
    applyBpm(value, writeField);
    if (bpm !== prev) onManualBpmChange();
  }

  function autoTick() {
    if (!autoEnabled || autoCapReached || !running) return;
    if (bpm >= autoCap) {
      autoCapReached = true;
      autoElapsedMs = 0;
      autoSegmentStart = null;
      renderAuto();
      return;
    }
    if (autoElapsed() >= autoMinutes * 60000) autoFire();
  }

  function autoFire() {
    const target = Math.min(autoCap, bpm + autoStep);
    const gained = target - bpm;
    applyBpm(target, true);
    autoElapsedMs = 0;
    if (target >= autoCap) {
      autoCapReached = true;
      autoSegmentStart = null;
    } else {
      autoSegmentStart = Date.now();
    }
    bpmDisplay.classList.remove('bump');
    void bpmDisplay.offsetWidth;
    bpmDisplay.classList.add('bump');
    showToast('+' + gained + ' BPM → ' + target, null);
    renderAuto();
  }

  function renderAuto() {
    const intervalMs = autoMinutes * 60000;
    const elapsed = autoElapsed();
    const remain = Math.max(0, intervalMs - elapsed);
    const target = Math.min(autoCap, bpm + autoStep);
    const autoLocked = !autoEnabled || followLocked();
    autoFieldsEl.classList.toggle('disabled', autoLocked);
    autoNField.disabled = autoLocked;
    autoMField.disabled = autoLocked;
    autoCapField.disabled = autoLocked;
    autoBadgeEl.hidden = !(autoEnabled && autoCapReached);
    autoBadgeEl.textContent = 'Потолок ' + autoCap + ' достигнут';
    if (!autoEnabled) {
      autoStatusEl.textContent = 'Выключено';
    } else if (autoCapReached) {
      autoStatusEl.textContent = 'Ускорений больше не будет';
    } else if (running) {
      autoStatusEl.textContent = 'Следующий +' + autoStep + ' через ' + formatTime(remain) + ' → ' + target + ' BPM';
    } else {
      autoStatusEl.textContent = 'На паузе · следующий +' + autoStep + ' через ' + formatTime(remain);
    }
    const pct = autoEnabled && !autoCapReached ? Math.min(100, (elapsed / intervalMs) * 100) : 0;
    autoProgressEl.style.width = pct + '%';
  }

  const SYNC_TONES = [1500, 1700, 1900, 2100];
  const HOST_SYNC_F = 1000;
  const PLL_STEP_MS = 5;
  const SYNTH_OWN_DELAY = 0.03;
  const WORKLET_SRC = `
class SyncDetector extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.sr = sampleRate;
    this.bands = (options.processorOptions && options.processorOptions.bands) || [];
    this.reset();
    this.frame = 0;
    this.lvlFrame = 0;
    this.port.onmessage = (e) => {
      if (e.data && e.data.type === 'bands') { this.bands = e.data.bands; this.reset(); }
    };
  }
  reset() {
    this.f = this.bands.map((b) => this.coeffs(b.f));
    this.env = this.bands.map(() => 0);
    this.floor = this.bands.map(() => 0.002);
    this.last = this.bands.map(() => -1);
  }
  coeffs(fc) {
    const w = 2 * Math.PI * fc / this.sr;
    const al = Math.sin(w) / 20;
    const a0 = 1 + al;
    return { b0: al / a0, b2: -al / a0, a1: (-2 * Math.cos(w)) / a0, a2: (1 - al) / a0, x1: 0, x2: 0, y1: 0, y2: 0 };
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    let sum = 0;
    for (let i = 0; i < ch.length; i++) {
      const x = ch[i];
      sum += x * x;
      for (let b = 0; b < this.bands.length; b++) {
        const f = this.f[b];
        const y = f.b0 * x + f.b2 * f.x2 - f.a1 * f.y1 - f.a2 * f.y2;
        f.x2 = f.x1; f.x1 = x; f.y2 = f.y1; f.y1 = y;
        const a = Math.abs(y);
        this.env[b] = a > this.env[b] ? a : this.env[b] * 0.999;
        if (a < this.env[b]) this.floor[b] = this.floor[b] * 0.999 + a * 0.001;
        const thr = Math.max(this.floor[b] * 8, 0.01);
        const t = (this.frame + i) / this.sr;
        if (this.env[b] > thr && t - this.last[b] > 0.12) {
          this.last[b] = t;
          this.port.postMessage({ type: 'onset', band: this.bands[b].name, t: t, energy: this.env[b] });
        }
      }
    }
    this.frame += ch.length;
    if (this.frame - this.lvlFrame > this.sr * 0.05) {
      this.lvlFrame = this.frame;
      this.port.postMessage({ type: 'level', rms: Math.sqrt(sum / ch.length) });
    }
    return true;
  }
}
registerProcessor('sync-detector', SyncDetector);
`;

  const modeHostBtn = document.getElementById('modeHost');
  const modeFollowBtn = document.getElementById('modeFollow');
  const modeStopBtn = document.getElementById('modeStop');
  const ownToneSelect = document.getElementById('ownTone');
  const micLevelEl = document.getElementById('micLevel');
  const syncStatusEl = document.getElementById('syncStatus');
  const followBadgeEl = document.getElementById('followBadge');

  let syncMode = 'off';
  let ownTone = SYNC_TONES[Math.floor(Math.random() * SYNC_TONES.length)];
  let micStream = null;
  let micSource = null;
  let micNode = null;
  let workletReady = null;
  let hostOnsets = [];
  let lastHostT = null;
  let hostCount = 0;
  let syncLocked = false;
  let hostSilent = false;
  let pllOffset = 0;
  let eCaptured = false;
  let micLevel = 0;
  let synthTimer = null;
  let nextSynthHostT = 0;
  let synthCount = 0;
  const urlParams = new URLSearchParams(location.search);
  const debug = urlParams.has('debug');
  const synth = urlParams.has('synth');

  function setSyncStatus(text, cls) {
    syncStatusEl.textContent = text;
    syncStatusEl.className = 'sync-status' + (cls ? ' ' + cls : '');
  }

  function updateSyncControls() {
    const locked = followLocked();
    slider.disabled = locked;
    numberField.disabled = locked;
    accentPreset.disabled = locked;
    startBtn.disabled = locked;
    tapBtn.disabled = locked;
    autoToggleEl.disabled = locked;
    for (const key of Object.keys(groupBtns)) groupBtns[key].disabled = locked;
    for (const d of dots) d.disabled = locked;
    ownToneSelect.disabled = syncMode !== 'follow';
    modeStopBtn.disabled = syncMode === 'off';
    modeHostBtn.setAttribute('aria-pressed', String(syncMode === 'host'));
    modeFollowBtn.setAttribute('aria-pressed', String(syncMode === 'follow'));
    followBadgeEl.hidden = !locked;
    renderAuto();
  }

  function syncBands() {
    return [{ name: 'host', f: HOST_SYNC_F }, { name: 'own', f: ownTone }];
  }

  function syncMedian(xs) {
    const s = xs.slice().sort((a, b) => a - b);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  async function attachMic() {
    ensureAudio();
    if (!workletReady) {
      const url = URL.createObjectURL(new Blob([WORKLET_SRC], { type: 'application/javascript' }));
      workletReady = ctx.audioWorklet.addModule(url);
    }
    await workletReady;
    micNode = new AudioWorkletNode(ctx, 'sync-detector', { processorOptions: { bands: syncBands() } });
    micNode.port.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'onset') handleOnset(m.band, m.t, m.energy);
      else if (m.type === 'level') micLevel = m.rms;
    };
    micSource = ctx.createMediaStreamSource(micStream);
    micSource.connect(micNode);
  }

  function detachMic() {
    if (micNode) {
      micNode.port.onmessage = null;
      micNode.disconnect();
      micNode = null;
    }
    if (micSource) {
      micSource.disconnect();
      micSource = null;
    }
    if (micStream) {
      for (const t of micStream.getTracks()) t.stop();
      micStream = null;
    }
    micLevel = 0;
  }

  function stopSync(silent) {
    clearInterval(synthTimer);
    synthTimer = null;
    detachMic();
    syncMode = 'off';
    syncLocked = false;
    hostSilent = false;
    pllOffset = 0;
    eCaptured = false;
    hostOnsets = [];
    lastHostT = null;
    hostCount = 0;
    if (running) stop();
    setSyncStatus('локально', '');
    updateSyncControls();
    if (!silent) showToast('Синхронизация выключена', null);
  }

  function startHost() {
    stopSync(true);
    syncMode = 'host';
    setSyncStatus('ведущий: 1000 Гц', 'good');
    updateSyncControls();
  }

  async function startFollow() {
    stopSync(true);
    syncMode = 'follow';
    setSyncStatus('слушаю…', 'warn');
    updateSyncControls();
    if (synth) {
      beginSynth();
      return;
    }
    try {
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } catch (err) {
      syncMode = 'off';
      setSyncStatus('локально', '');
      updateSyncControls();
      showToast('Микрофон недоступен — локальный режим', null);
      return;
    }
    try {
      await attachMic();
    } catch (err) {
      detachMic();
      syncMode = 'off';
      setSyncStatus('локально', '');
      updateSyncControls();
      showToast('AudioWorklet недоступен — локальный режим', null);
    }
  }

  function beginSynth() {
    ensureAudio();
    nextSynthHostT = ctx.currentTime + 0.3;
    synthCount = 0;
    synthTimer = setInterval(() => {
      if (!ctx || syncMode !== 'follow') return;
      while (nextSynthHostT < ctx.currentTime + 0.05) {
        const i = synthCount++;
        handleOnset('host', nextSynthHostT, i % 4 === 0 ? 0.8 : 0.35);
        nextSynthHostT += 0.5;
      }
    }, 25);
  }

  function anchorSync() {
    if (!syncLocked || lastHostT === null || !ctx) return;
    cancelPendingClicks();
    nextNoteTime = lastHostT + 60 / bpm + pllOffset;
    nextBeat = hostCount % beatsPerMeasure;
    scheduler();
  }

  function startSyncPlayback() {
    ensureAudio();
    if (running) return;
    running = true;
    timerOnPlay();
    startTimer();
    requestAnimationFrame(visualLoop);
    updateTransport();
    anchorSync();
  }

  function handleOnset(band, t, energy) {
    if (syncMode !== 'follow') return;
    if (debug) console.log('[sync] onset', band, t.toFixed(4), energy.toFixed(3));
    if (band === 'host') {
      hostOnsets.push({ t, energy });
      if (hostOnsets.length > 16) hostOnsets.shift();
      lastHostT = t;
      hostCount++;
      if (hostOnsets.length >= 4) {
        const iv = [];
        for (let i = 1; i < hostOnsets.length; i++) iv.push((hostOnsets[i].t - hostOnsets[i - 1].t) * 1000);
        const med = syncMedian(iv.slice(-8));
        if (med > 0) {
          const nb = Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(60000 / med)));
          if (nb !== bpm) {
            applyBpm(nb, true);
            if (syncLocked) anchorSync();
          }
        }
      }
      const strong = energy > syncMedian(hostOnsets.map((o) => o.energy)) * 1.5;
      accents[(hostCount - 1) % beatsPerMeasure] = strong;
      syncDots();
      if (!syncLocked && hostOnsets.length >= 4) {
        syncLocked = true;
        eCaptured = false;
        setSyncStatus('ловлю ритм', 'warn');
        updateSyncControls();
        startSyncPlayback();
      } else if (hostSilent) {
        hostSilent = false;
        setSyncStatus('ловлю ритм', 'warn');
        startSyncPlayback();
      }
      if (debug) console.log('[sync] bpm', bpm, 'offset', (pllOffset * 1000).toFixed(1));
      return;
    }
    if (!syncLocked) return;
    let host = null;
    let best = 0.25;
    for (const o of hostOnsets) {
      const d = Math.abs(t - o.t);
      if (d < best) {
        best = d;
        host = o;
      }
    }
    if (!host) return;
    const e = t - host.t;
    if (!eCaptured) {
      pllOffset -= e;
      eCaptured = true;
    } else {
      pllOffset -= Math.max(-PLL_STEP_MS, Math.min(PLL_STEP_MS, e * 1000)) / 1000;
    }
    anchorSync();
    const ms = Math.round(Math.abs(e) * 1000);
    setSyncStatus('в унисоне ±' + ms + ' мс', ms < 10 ? 'good' : ms < 30 ? 'warn' : 'bad');
    if (debug) console.log('[sync] e', (e * 1000).toFixed(1), 'offset', (pllOffset * 1000).toFixed(1), 'bpm', bpm);
  }

  modeHostBtn.addEventListener('click', startHost);
  modeFollowBtn.addEventListener('click', startFollow);
  modeStopBtn.addEventListener('click', () => stopSync(false));
  ownToneSelect.addEventListener('change', () => {
    ownTone = Number(ownToneSelect.value);
    if (micNode) micNode.port.postMessage({ type: 'bands', bands: syncBands() });
  });

  startBtn.addEventListener('click', toggle);
  tapBtn.addEventListener('click', tapTempo);
  muteBtn.addEventListener('click', toggleMute);
  volSlider.addEventListener('input', () => setVolume(Number(volSlider.value)));
  resetSettingsBtn.addEventListener('click', resetSettings);

  slider.addEventListener('input', () => manualBpm(Number(slider.value), true));

  numberField.addEventListener('input', () => {
    const v = parseInt(numberField.value, 10);
    if (Number.isFinite(v) && v >= BPM_MIN && v <= BPM_MAX) manualBpm(v, false);
  });
  numberField.addEventListener('change', () => {
    const v = parseInt(numberField.value, 10);
    manualBpm(Number.isFinite(v) ? v : bpm, true);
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

  VOICE_ORDER.forEach((key) => {
    voiceBtns[key].addEventListener('click', () => setVoice(key, true));
  });

  resetBtn.addEventListener('click', resetSession);
  toastUndoBtn.addEventListener('click', () => {
    if (undoFn) undoFn();
    hideToast();
  });

  autoToggleEl.addEventListener('change', () => {
    autoEnabled = autoToggleEl.checked;
    autoCapReached = false;
    resetAutoCountdown();
    persistAuto();
    renderAuto();
  });

  autoNField.addEventListener('input', () => {
    const v = Number(autoNField.value);
    if (Number.isFinite(v) && v >= 0.5 && v <= 60) {
      autoMinutes = v;
      persistAuto();
      renderAuto();
    }
  });
  autoNField.addEventListener('change', () => {
    autoMinutes = clampNum(autoNField.value, 0.5, 60, autoMinutes);
    autoNField.value = String(autoMinutes);
    persistAuto();
    renderAuto();
  });

  autoMField.addEventListener('input', () => {
    const v = Number(autoMField.value);
    if (Number.isFinite(v) && v >= 1 && v <= 20) {
      autoStep = Math.round(v);
      persistAuto();
      renderAuto();
    }
  });
  autoMField.addEventListener('change', () => {
    autoStep = Math.round(clampNum(autoMField.value, 1, 20, autoStep));
    autoMField.value = String(autoStep);
    persistAuto();
    renderAuto();
  });

  autoCapField.addEventListener('input', () => {
    const v = Number(autoCapField.value);
    if (Number.isFinite(v) && v >= 30 && v <= 240) {
      autoCap = Math.round(v);
      if (bpm < autoCap) autoCapReached = false;
      persistAuto();
      renderAuto();
    }
  });
  autoCapField.addEventListener('change', () => {
    autoCap = Math.round(clampNum(autoCapField.value, 30, 240, autoCap));
    autoCapField.value = String(autoCap);
    if (bpm < autoCap) autoCapReached = false;
    persistAuto();
    renderAuto();
  });

  window.addEventListener('pagehide', persistPractice);
  window.addEventListener('beforeunload', persistPractice);

  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (e.code === 'Space') {
      if (e.repeat || followLocked()) return;
      if (t && (t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && t.type === 'checkbox'))) return;
      e.preventDefault();
      toggle();
      return;
    }
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (e.code === 'KeyM') {
      toggleMute();
      return;
    }
    const m = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
    if (m) setVoice(VOICE_ORDER[Number(m[1]) - 1], true);
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && running) scheduler();
  });

  buildBeats();
  updateGroupings();
  applyBpm(bpm, true);
  updateTransport();
  loadSound();
  renderVolume();
  updateMuteUI();
  updateVoiceUI();
  loadAuto();
  autoToggleEl.checked = autoEnabled;
  autoNField.value = String(autoMinutes);
  autoMField.value = String(autoStep);
  autoCapField.value = String(autoCap);
  ownToneSelect.value = String(ownTone);
  updateSyncControls();
  renderPractice();
  renderAuto();
  setInterval(() => {
    renderPractice();
    renderAuto();
    micLevelEl.style.width = Math.min(100, Math.round(micLevel * 300)) + '%';
  }, UI_EVERY_MS);
})();