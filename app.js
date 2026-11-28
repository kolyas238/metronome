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
  const LS_TRIM = 'metronome.trim';
  const LS_ROOM = 'metronome.session';
  const VOL_DEFAULT = 80;
  const CODE_LEN = 6;
  const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const SDK_BASE = 'https://www.gstatic.com/firebasejs/10.12.2/';
  const BPM_PUBLISH_MS = 80;
  const LEAD_IN_MS = 400;
  const CAL_SAMPLES = 16;
  const CAL_GAP_MS = 60;
  const LS_CLOCK = 'metronome.clock';
  const CLOCK_FRESH_MS = 3600000;
  const CAL_EVERY_MS = 30000;
  const HOST_GRACE_MS = 5000;
  const TRIM_MAX = 50;
  const OFFSET_STEP_MS = 5;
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
  const netChip = document.getElementById('netChip');
  const sessStatusEl = document.getElementById('sessStatus');
  const sessNoteEl = document.getElementById('sessNote');
  const googleBtn = document.getElementById('googleBtn');
  const sessUserEl = document.getElementById('sessUser');
  const sessAvatarEl = document.getElementById('sessAvatar');
  const sessNameEl = document.getElementById('sessName');
  const signOutBtn = document.getElementById('signOutBtn');
  const sessLobbyEl = document.getElementById('sessLobby');
  const createSessionBtn = document.getElementById('createSession');
  const joinCodeField = document.getElementById('joinCode');
  const joinSessionBtn = document.getElementById('joinSession');
  const sessActiveEl = document.getElementById('sessActive');
  const sessCodeEl = document.getElementById('sessCode');
  const copyCodeBtn = document.getElementById('copyCode');
  const copyLinkBtn = document.getElementById('copyLink');
  const leaveSessionBtn = document.getElementById('leaveSession');
  const sessOffsetEl = document.getElementById('sessOffset');
  const sessCountEl = document.getElementById('sessCount');
  const hostBadgeEl = document.getElementById('hostBadge');
  const sessParticipantsEl = document.getElementById('sessParticipants');
  const trimSlider = document.getElementById('trimSlider');
  const trimValueEl = document.getElementById('trimValue');
  const sessQualityEl = document.getElementById('sessQuality');
  const leadInEl = document.getElementById('leadIn');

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

  let fb = null;
  let authUser = null;
  let netState = 'local';
  let sess = null;
  let offsetSamples = [];
  let offsetMs = 0;
  let clockOffset = 0;
  let appliedOffset = 0;
  let clockRtt = 0;
  let useInfoOffset = true;
  let calibrating = false;
  let lastCalAt = 0;
  let calTimer = null;
  let hostGoneAt = null;
  let pausedByHost = false;
  let btWarned = false;
  let pendingGrid = null;
  let trimMs = 0;
  let pendingJoinCode = null;
  let bpmPublishTimer = null;
  let pendingBpm = null;
  let avatarUrl = null;
  let schedPrevWall = null;
  let schedPrevCtx = null;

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
    const v = VOICES[id] || VOICES.click;
    const p = v[kind] || v.beat;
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
  }

  function scheduler() {
    if (!running || !ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    const now = ctx.currentTime;
    // В фоне rAF не работает: чистим устаревшие визуальные события, чтобы очередь не росла.
    // Запас 0.1 с, чтобы не отобрать событие у кадра rAF, который вот-вот его отрендерит.
    while (visualQueue.length && visualQueue[0].time < now - 0.1) visualQueue.shift();
    if (sess) {
      // Фоновая вкладка/окно может заморозить audio-часы: якорь server→ctx уплывает.
      const wall = serverNowMs();
      const ctxMs = now * 1000;
      const drift = schedPrevWall === null ? 0 : (wall - schedPrevWall) - (ctxMs - schedPrevCtx);
      schedPrevWall = wall;
      schedPrevCtx = ctxMs;
      if (Math.abs(drift) > 250) reanchor();
      if (pendingGrid && serverNowMs() >= pendingGrid.at - 30) applyPendingGrid();
    }
    const horizon = now + (document.hidden && !worker ? LOOKAHEAD_HIDDEN_S : LOOKAHEAD_S);
    while (nextNoteTime < horizon) {
      nextNoteTime -= stepOffset() / 1000;
      scheduleClick(nextBeat, nextNoteTime);
      if (sess) {
        sess.lastHitLattice = Date.now() + (nextNoteTime - now) * 1000 + outputLatencyS() * 1000 + appliedOffset - trimMs;
      }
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
    if (sess) {
      if (sess.isHost) {
        publishState({ running: true, startAtServerMs: serverNowMs() + LEAD_IN_MS });
      }
      return;
    }
    await localStart();
  }

  async function localStart() {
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
    if (sess) {
      if (sess.isHost) publishState({ running: false });
      return;
    }
    localStop();
  }

  function cancelPending() {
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

  function localStop() {
    running = false;
    schedPrevWall = null;
    schedPrevCtx = null;
    timerOnStop();
    stopTimer();
    cancelPending();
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
      dots[i].disabled = guestLocked();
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

  function accentsForPreset(preset) {
    return accents.map((_, i) => preset === 'all' || (preset === 'first' && i === 0));
  }

  function toggleAccent(i) {
    const next = accents.slice();
    next[i] = !next[i];
    if (sess && sess.isHost) {
      publishState({ accents: next });
      return;
    }
    accents = next;
    accentPreset.value = 'custom';
    syncDots();
  }

  function applyAccentPreset(preset) {
    if (preset === 'custom') return;
    const next = accentsForPreset(preset);
    if (sess && sess.isHost) {
      publishState({ accents: next });
      return;
    }
    accents = next;
    syncDots();
  }

  function applyGrouping(key) {
    const idxs = GROUPINGS[key];
    const next = accents.map((_, i) => idxs.includes(i));
    if (sess && sess.isHost) {
      publishState({ accents: next });
      return;
    }
    accents = next;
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
      if (avg > 0) rhythmBpm(Math.round(60000 / avg), true);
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
    setVolume(VOL_DEFAULT);
    voice = 'click';
    updateVoiceUI();
    persistSound();
    if (sess) {
      setTrim(0);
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

  function rhythmBpm(value, writeField) {
    if (sess && sess.isHost) {
      const v = Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(value)));
      slider.value = String(v);
      pendingBpm = v;
      if (bpmPublishTimer === null) {
        bpmPublishTimer = setTimeout(() => {
          bpmPublishTimer = null;
          const val = pendingBpm;
          pendingBpm = null;
          if (val !== null) publishState({ bpm: val, startAtServerMs: serverNowMs() + LEAD_IN_MS });
        }, BPM_PUBLISH_MS);
      }
      return;
    }
    manualBpm(value, writeField);
  }

  function autoTick() {
    if (guestLocked() || !autoEnabled || autoCapReached || !running) return;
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
    if (sess && sess.isHost) publishState({ bpm: target, startAtServerMs: serverNowMs() + LEAD_IN_MS });
    else applyBpm(target, true);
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
    const autoLocked = !autoEnabled || guestLocked();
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

  function guestLocked() {
    return Boolean(sess && !sess.isHost);
  }

  function serverNowMs() {
    return Date.now() + appliedOffset;
  }

  function outputLatencyS() {
    if (!ctx) return 0;
    const v = ctx.outputLatency || ctx.baseLatency || 0;
    return Number.isFinite(v) ? v : 0;
  }

  function stepOffset() {
    if (useInfoOffset) return 0;
    const d = clockOffset - appliedOffset;
    const step = Math.max(-OFFSET_STEP_MS, Math.min(OFFSET_STEP_MS, d));
    appliedOffset += step;
    return step;
  }

  function renderQuality() {
    if (!sess) {
      sessQualityEl.textContent = '';
      sessQualityEl.className = '';
      return;
    }
    if (calibrating && !clockRtt) {
      sessQualityEl.textContent = 'калибровка…';
      sessQualityEl.className = 'q-warn';
      return;
    }
    if (useInfoOffset && !clockRtt) {
      sessQualityEl.textContent = 'калибровка недоступна';
      sessQualityEl.className = 'q-bad';
      return;
    }
    const err = Math.round(clockRtt / 2 + Math.abs(clockOffset - appliedOffset));
    sessQualityEl.textContent = 'RTT ' + Math.round(clockRtt) + ' мс · ±' + err + ' мс';
    sessQualityEl.className = err < 25 ? 'q-good' : err < 60 ? 'q-warn' : 'q-bad';
  }

  async function runCalibration() {
    if (!sess || !fb || !authUser || calibrating) return;
    calibrating = true;
    lastCalAt = Date.now();
    const api = fb.api;
    const clockRef = api.ref(fb.db, 'sessions/' + sess.code + '/clock/' + authUser.uid);
    const samples = [];
    try {
      for (let i = 0; i < CAL_SAMPLES; i++) {
        const send = Date.now();
        await api.set(clockRef, { clientSendMs: send, serverMs: api.serverTimestamp() });
        const snap = await api.get(clockRef);
        const receive = Date.now();
        const v = snap.val();
        if (v && typeof v.serverMs === 'number') {
          samples.push({ rtt: receive - send, offset: v.serverMs - (send + receive) / 2 });
        }
        await new Promise((r) => setTimeout(r, CAL_GAP_MS));
      }
    } catch (err) {
      calibrating = false;
      useInfoOffset = true;
      renderQuality();
      return;
    }
    calibrating = false;
    if (!sess) return;
    if (samples.length >= 4) {
      samples.sort((a, b) => a.rtt - b.rtt);
      const best = samples.slice(0, Math.ceil(samples.length / 2));
      clockRtt = median(best.map((s) => s.rtt));
      clockOffset = median(best.map((s) => s.offset));
      useInfoOffset = false;
      if (!running) appliedOffset = clockOffset;
      lsSet(LS_CLOCK, JSON.stringify({ offset: clockOffset, rtt: clockRtt, at: Date.now() }));
    }
    renderQuality();
  }

  function loadClock() {
    try {
      const raw = JSON.parse(localStorage.getItem(LS_CLOCK) || 'null');
      if (raw && Number.isFinite(raw.offset) && Number.isFinite(raw.rtt) && Date.now() - raw.at < CLOCK_FRESH_MS) {
        clockOffset = raw.offset;
        clockRtt = raw.rtt;
        useInfoOffset = false;
        appliedOffset = clockOffset;
      }
    } catch (err) { /* повреждённое хранилище */ }
  }

  function maybeCalibrate() {
    if (sess && !calibrating && Date.now() - lastCalAt > 5000) runCalibration();
  }

  function warnBluetooth() {
    if (!btWarned && outputLatencyS() > 0.08) {
      btWarned = true;
      showToast('Bluetooth-наушники дают задержку — для унисона лучше провод или динамики', null);
    }
  }

  function attachPresence() {
    if (!sess || !fb || !authUser) return;
    const api = fb.api;
    const meRef = api.ref(fb.db, 'sessions/' + sess.code + '/participants/' + authUser.uid);
    api.set(meRef, { name: authUser.displayName || 'Гость', joinedAt: Date.now() }).catch(() => { /* сеть могла упасть */ });
    api.onDisconnect(meRef).cancel();
    api.onDisconnect(meRef).remove();
  }

  function onConnected() {
    if (!sess) return;
    attachPresence();
    runCalibration();
    if (running) reanchor();
  }

  function saveSession() {
    if (sess) lsSet(LS_ROOM, JSON.stringify({ code: sess.code, role: sess.isHost ? 'host' : 'guest' }));
  }

  function loadSavedSession() {
    try {
      const raw = JSON.parse(localStorage.getItem(LS_ROOM) || 'null');
      if (raw && typeof raw.code === 'string' && raw.code.length === CODE_LEN) return raw;
    } catch (err) { /* повреждённое хранилище */ }
    return null;
  }

  function median(xs) {
    const s = xs.slice().sort((a, b) => a - b);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  function asArray(v) {
    if (Array.isArray(v)) return v.slice();
    if (v && typeof v === 'object') return Object.keys(v).sort((a, b) => a - b).map((k) => Boolean(v[k]));
    return [];
  }

  function loadTrim() {
    trimMs = Math.round(clampNum(lsGet(LS_TRIM), -TRIM_MAX, TRIM_MAX, 0));
  }

  function renderTrim() {
    trimSlider.value = String(trimMs);
    trimValueEl.textContent = trimMs + ' мс';
    trimSlider.disabled = !sess;
  }

  function setTrim(v) {
    trimMs = Math.round(clampNum(v, -TRIM_MAX, TRIM_MAX, 0));
    lsSet(LS_TRIM, trimMs);
    renderTrim();
    if (sess && running) reanchor();
  }

  function renderNet() {
    const cls = sess && netState === 'online' ? 'online' : netState === 'connecting' ? 'connecting' : 'local';
    const text = cls === 'online' ? 'в унисоне' : cls === 'connecting' ? 'подключение' : 'локально';
    netChip.className = 'net-chip ' + cls;
    netChip.textContent = text;
    sessStatusEl.className = 'sess-status ' + cls;
    sessStatusEl.textContent = text;
  }

  function matchPreset(acc) {
    if (acc.length && acc.every(Boolean)) return 'all';
    if (acc.every((a) => !a)) return 'none';
    if (acc[0] && acc.slice(1).every((a) => !a)) return 'first';
    return 'custom';
  }

  function updateSessionControls() {
    const locked = guestLocked();
    slider.disabled = locked;
    numberField.disabled = locked;
    meterSelect.disabled = locked;
    accentPreset.disabled = locked;
    startBtn.disabled = locked;
    tapBtn.disabled = locked;
    autoToggleEl.disabled = locked;
    for (const key of Object.keys(groupBtns)) groupBtns[key].disabled = locked;
    for (const d of dots) d.disabled = locked;
    renderAuto();
  }

  function renderSession() {
    renderNet();
    const signedIn = Boolean(authUser);
    googleBtn.hidden = signedIn || netState !== 'online';
    sessUserEl.hidden = !signedIn;
    if (signedIn) sessNameEl.textContent = authUser.displayName || 'Гость';
    sessLobbyEl.hidden = !signedIn || Boolean(sess) || netState !== 'online';
    sessActiveEl.hidden = !sess;
    sessNoteEl.textContent = netState !== 'online'
      ? 'Локальный режим: сеть или конфиг Firebase недоступны.'
      : sess
        ? (sess.isHost ? 'Вы ведущий: ритм общий для всех участников.' : 'Ритм ведёт хост; личные настройки остаются локальными.')
        : signedIn ? 'Создайте сессию или войдите по коду.' : 'Без входа всё работает локально.';
    if (sess) {
      sessCodeEl.textContent = sess.code;
      const uids = Object.keys(sess.participants || {});
      sessCountEl.textContent = 'участников: ' + uids.length;
      hostBadgeEl.hidden = sess.isHost;
      if (!sess.isHost) {
        const host = (sess.participants || {})[sess.hostUid];
        hostBadgeEl.textContent = 'ведущий: ' + (host ? host.name : '…');
      }
      sessParticipantsEl.textContent = '';
      for (const uid of uids) {
        const chip = document.createElement('span');
        chip.className = 'sess-participant' + (uid === sess.hostUid ? ' host' : '');
        chip.textContent = sess.participants[uid].name + (uid === sess.hostUid ? ' · ведущий' : '');
        sessParticipantsEl.appendChild(chip);
      }
    } else {
      sessCountEl.textContent = 'участников: 0';
      hostBadgeEl.hidden = true;
      sessParticipantsEl.textContent = '';
    }
    sessOffsetEl.textContent = 'offset: ' + Math.round(appliedOffset) + ' мс';
    renderQuality();
    renderTrim();
    updateSessionControls();
  }

  function publishState(patch) {
    if (!sess || !sess.isHost || !fb) return;
    sess.epochLocal += 1;
    const next = Object.assign({}, sess.state, patch, { epoch: sess.epochLocal });
    sess.state = next;
    applyMirror(next);
    fb.api.update(fb.api.ref(fb.db, 'sessions/' + sess.code + '/state'), next).catch(() => {
      showToast('Не удалось отправить состояние сессии', null);
    });
  }

  function applyState(st) {
    if (!sess || !st || typeof st.epoch !== 'number' || st.epoch <= sess.state.epoch) return;
    sess.state = st;
    applyMirror(st);
  }

  function applyGridVars(st, acc) {
    const prevBpm = bpm;
    applyBpm(st.bpm, true);
    meterSelect.value = String(st.sig);
    if (st.sig !== beatsPerMeasure) {
      beatsPerMeasure = st.sig;
      accents = acc;
      buildBeats();
      updateGroupings();
    } else {
      accents = acc;
      syncDots();
    }
    accentPreset.value = matchPreset(accents);
    if (st.bpm !== prevBpm) onManualBpmChange();
  }

  function applyMirror(st) {
    const acc = asArray(st.accents);
    const gridChanged = st.bpm !== bpm || st.sig !== beatsPerMeasure || st.startAtServerMs !== sess.anchorStart;
    if (st.running) {
      if (!running) {
        applyGridVars(st, acc);
        sess.anchorStart = st.startAtServerMs;
        ensureAudio();
        running = true;
        timerOnPlay();
        startTimer();
        requestAnimationFrame(visualLoop);
        updateTransport();
        reanchor();
        warnBluetooth();
      } else if (gridChanged) {
        // Новая сетка вступает в силу по абсолютному server-таймлайну (lead-in),
        // а не по моменту получения сообщения — все устройства переключаются синхронно.
        pendingGrid = { at: st.startAtServerMs, st, acc };
      } else {
        accents = acc;
        syncDots();
        accentPreset.value = matchPreset(accents);
      }
    } else {
      pendingGrid = null;
      applyGridVars(st, acc);
      sess.anchorStart = st.startAtServerMs;
      if (running) localStop();
    }
    renderSession();
  }

  function applyPendingGrid() {
    const p = pendingGrid;
    pendingGrid = null;
    applyGridVars(p.st, p.acc);
    sess.anchorStart = p.st.startAtServerMs;
    reanchor();
    renderSession();
  }

  function reanchor() {
    if (!sess || !ctx || !running) return;
    cancelPending();
    const period = 60000 / bpm;
    const nowS = serverNowMs() - trimMs;
    const start = sess.anchorStart;
    // Без флама: первый удар новой сетки не раньше чем через 120 мс после последнего
    // сыгранного (в координатах решётки, offset сокращается — одинаково на всех устройствах).
    let k = Math.max(0, Math.ceil((nowS - start) / period));
    if (sess.lastHitLattice !== null) {
      k = Math.max(k, Math.ceil((sess.lastHitLattice + 120 - start) / period));
    }
    nextNoteTime = ctx.currentTime + (start + k * period - nowS) / 1000 - outputLatencyS();
    nextBeat = ((k % beatsPerMeasure) + beatsPerMeasure) % beatsPerMeasure;
    scheduler();
  }

  function genCode() {
    const a = new Uint32Array(CODE_LEN);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(a);
    else for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 4294967296);
    let s = '';
    for (let i = 0; i < CODE_LEN; i++) s += CODE_ALPHABET[a[i] % CODE_ALPHABET.length];
    return s;
  }

  function sessionLink() {
    if (!sess) return '';
    if (location.protocol === 'file:') return sess.code;
    return location.origin + location.pathname + '?session=' + sess.code;
  }

  function copyText(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast(okMsg, null),
        () => showToast('Не удалось скопировать', null)
      );
    } else {
      showToast('Не удалось скопировать', null);
    }
  }

  function loadAvatar(user) {
    if (avatarUrl) {
      URL.revokeObjectURL(avatarUrl);
      avatarUrl = null;
    }
    sessAvatarEl.hidden = true;
    sessAvatarEl.removeAttribute('src');
    if (!user || !user.photoURL) return;
    fetch(user.photoURL)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error('avatar'))))
      .then((b) => {
        avatarUrl = URL.createObjectURL(b);
        sessAvatarEl.src = avatarUrl;
        sessAvatarEl.hidden = false;
      })
      .catch(() => { /* аватар необязателен */ });
  }

  async function enterSession(code, isHost, silent) {
    const api = fb.api;
    const root = api.ref(fb.db, 'sessions/' + code);
    const snap = await api.get(root);
    const val = snap.val();
    if (!val || !val.hostUid) {
      if (!silent) showToast('Сессия не найдена', null);
      return false;
    }
    leaveSession(true);
    sess = {
      code,
      isHost,
      hostUid: val.hostUid,
      state: { epoch: 0, running: false, bpm, sig: beatsPerMeasure, accents: accents.slice(), startAtServerMs: 0 },
      epochLocal: val.state ? val.state.epoch : 0,
      anchorStart: null,
      lastHitLattice: null,
      participants: {},
      hostPresent: true,
      unsubs: [],
    };
    hostGoneAt = null;
    pausedByHost = false;
    pendingGrid = null;
    saveSession();
    attachPresence();
    sess.unsubs.push(api.onValue(api.child(root, 'state'), (s) => applyState(s.val())));
    sess.unsubs.push(api.onValue(api.child(root, 'participants'), (s) => {
      if (!sess) return;
      sess.participants = s.val() || {};
      const present = Boolean(sess.participants[sess.hostUid]);
      if (present) {
        hostGoneAt = null;
        if (pausedByHost && sess.state.running) {
          pausedByHost = false;
          applyMirror(sess.state);
          showToast('Ведущий вернулся — продолжаем', null);
        }
      } else if (!sess.isHost) {
        hostGoneAt = hostGoneAt || Date.now();
      }
      sess.hostPresent = present;
      renderSession();
    }));
    loadClock();
    calTimer = setInterval(maybeCalibrate, CAL_EVERY_MS);
    runCalibration();
    renderSession();
    applyState(val.state);
    warnBluetooth();
    return true;
  }

  function leaveSession(silent) {
    if (!sess) return;
    const api = fb.api;
    const root = api.ref(fb.db, 'sessions/' + sess.code);
    const uid = authUser ? authUser.uid : null;
    const epoch = sess.state.epoch;
    const wasHost = sess.isHost;
    for (const un of sess.unsubs) un();
    sess = null;
    clearInterval(calTimer);
    calTimer = null;
    hostGoneAt = null;
    pausedByHost = false;
    pendingGrid = null;
    if (!silent) localStorage.removeItem(LS_ROOM);
    if (uid) {
      const meRef = api.child(root, 'participants/' + uid);
      api.onDisconnect(meRef).cancel();
      api.remove(meRef).catch(() => { /* сеть могла упасть */ });
    }
    if (wasHost) {
      api.onDisconnect(api.child(root, 'state')).cancel();
      api.update(api.child(root, 'state'), { running: false, epoch: epoch + 1 }).catch(() => { /* сеть могла упасть */ });
    }
    if (running) localStop();
    renderSession();
    if (!silent) showToast('Вы вышли из сессии', null);
  }

  async function createSession() {
    if (!fb || !authUser || sess) return;
    const api = fb.api;
    let code = '';
    try {
      for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = genCode();
        const snap = await api.get(api.ref(fb.db, 'sessions/' + candidate));
        if (!snap.exists()) {
          code = candidate;
          break;
        }
      }
    } catch (err) {
      showToast('Сессия не создана: ' + (err && err.code ? err.code : 'сеть'), null);
      return;
    }
    if (!code) {
      showToast('Не удалось подобрать код, попробуйте ещё раз', null);
      return;
    }
    ensureAudio();
    const uid = authUser.uid;
    try {
      await api.set(api.ref(fb.db, 'sessions/' + code), {
        hostUid: uid,
        state: { running: false, bpm, sig: beatsPerMeasure, accents: accents.slice(), startAtServerMs: 0, epoch: 1 },
        participants: { [uid]: { name: authUser.displayName || 'Гость', joinedAt: Date.now() } },
      });
      await enterSession(code, true);
    } catch (err) {
      showToast('Сессия не создана: ' + (err && err.code ? err.code : 'сеть'), null);
      return;
    }
    showToast('Сессия ' + code + ' создана', null);
  }

  async function joinSession(codeRaw) {
    if (!fb || !authUser || sess) return;
    const code = String(codeRaw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LEN);
    if (code.length !== CODE_LEN) {
      showToast('Код сессии — 6 символов', null);
      return;
    }
    ensureAudio();
    let ok = false;
    try {
      ok = await enterSession(code, false);
    } catch (err) {
      showToast('Не удалось войти: ' + (err && err.code ? err.code : 'сеть'), null);
      return;
    }
    if (ok) {
      joinCodeField.value = '';
      showToast('Вы в сессии ' + code, null);
    }
  }

  async function initFirebase() {
    const cfg = window.FIREBASE_CONFIG;
    if (!cfg || !cfg.apiKey || !cfg.databaseURL || location.protocol === 'file:') {
      netState = 'local';
      renderSession();
      return;
    }
    netState = 'connecting';
    renderSession();
    try {
      const [appMod, authMod, dbMod] = await Promise.all([
        import(SDK_BASE + 'firebase-app.js'),
        import(SDK_BASE + 'firebase-auth.js'),
        import(SDK_BASE + 'firebase-database.js'),
      ]);
      const app = appMod.initializeApp(cfg);
      const auth = authMod.getAuth(app);
      const db = dbMod.getDatabase(app);
      fb = {
        auth,
        db,
        api: {
          ref: dbMod.ref,
          child: dbMod.child,
          get: dbMod.get,
          set: dbMod.set,
          update: dbMod.update,
          remove: dbMod.remove,
          onValue: dbMod.onValue,
          onDisconnect: dbMod.onDisconnect,
          serverTimestamp: dbMod.serverTimestamp,
          GoogleAuthProvider: authMod.GoogleAuthProvider,
          signInWithPopup: authMod.signInWithPopup,
          signOut: authMod.signOut,
        },
      };
      netState = 'online';
      dbMod.onValue(dbMod.ref(db, '.info/serverTimeOffset'), (s) => {
        const v = Number(s.val());
        if (Number.isFinite(v)) {
          offsetSamples.push(v);
          if (offsetSamples.length > 7) offsetSamples.shift();
          offsetMs = median(offsetSamples);
          // Грубый offset — только bootstrap до первой своей калибровки.
          if (useInfoOffset) {
            appliedOffset = offsetMs;
            sessOffsetEl.textContent = 'offset: ' + Math.round(appliedOffset) + ' мс';
          }
        }
      });
      dbMod.onValue(dbMod.ref(db, '.info/connected'), (s) => {
        if (s.val() === true) onConnected();
      });
      authMod.onAuthStateChanged(auth, (user) => {
        authUser = user;
        if (!user && sess) leaveSession(true);
        loadAvatar(user);
        renderSession();
        if (user && pendingJoinCode) {
          const c = pendingJoinCode;
          pendingJoinCode = null;
          joinSession(c);
          return;
        }
        if (user && !sess) {
          const saved = loadSavedSession();
          if (saved) {
            enterSession(saved.code, saved.role === 'host', true)
              .then((ok) => {
                if (!ok) localStorage.removeItem(LS_ROOM);
              })
              .catch(() => {
                localStorage.removeItem(LS_ROOM);
              });
          }
        }
      });
      renderSession();
    } catch (err) {
      fb = null;
      netState = 'local';
      renderSession();
    }
  }

  startBtn.addEventListener('click', toggle);
  tapBtn.addEventListener('click', tapTempo);
  muteBtn.addEventListener('click', toggleMute);
  volSlider.addEventListener('input', () => setVolume(Number(volSlider.value)));
  resetSettingsBtn.addEventListener('click', resetSettings);

  googleBtn.addEventListener('click', async () => {
    if (!fb) return;
    try {
      await fb.api.signInWithPopup(fb.auth, new fb.api.GoogleAuthProvider());
    } catch (err) {
      showToast('Вход не выполнен: ' + (err && err.code ? err.code : 'ошибка'), null);
    }
  });
  signOutBtn.addEventListener('click', () => {
    leaveSession(false);
    if (fb) fb.api.signOut(fb.auth).catch(() => { /* уже вышли */ });
  });
  createSessionBtn.addEventListener('click', createSession);
  joinSessionBtn.addEventListener('click', () => joinSession(joinCodeField.value));
  joinCodeField.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') joinSession(joinCodeField.value);
  });
  leaveSessionBtn.addEventListener('click', () => leaveSession(false));
  copyCodeBtn.addEventListener('click', () => {
    if (sess) copyText(sess.code, 'Код скопирован');
  });
  copyLinkBtn.addEventListener('click', () => {
    if (sess) copyText(sessionLink(), 'Ссылка скопирована');
  });
  trimSlider.addEventListener('input', () => setTrim(Number(trimSlider.value)));

  slider.addEventListener('input', () => rhythmBpm(Number(slider.value), true));

  numberField.addEventListener('input', () => {
    const v = parseInt(numberField.value, 10);
    if (Number.isFinite(v) && v >= BPM_MIN && v <= BPM_MAX) rhythmBpm(v, false);
  });
  numberField.addEventListener('change', () => {
    const v = parseInt(numberField.value, 10);
    rhythmBpm(Number.isFinite(v) ? v : bpm, true);
  });

  meterSelect.addEventListener('change', () => {
    const sig = Number(meterSelect.value);
    let acc = Array.from({ length: sig }, (_, i) => Boolean(accents[i]));
    if (sig === 7 && accentPreset.value === 'first') acc = SEVEN_DEFAULT.slice();
    else if (accentPreset.value !== 'custom') {
      const preset = accentPreset.value;
      acc = acc.map((_, i) => preset === 'all' || (preset === 'first' && i === 0));
    }
    if (sess && sess.isHost) {
      publishState({ sig, accents: acc, startAtServerMs: serverNowMs() + LEAD_IN_MS });
      return;
    }
    beatsPerMeasure = sig;
    nextBeat = 0;
    accents = acc;
    if (sig === 7 && accentPreset.value === 'first') accentPreset.value = 'custom';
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
  window.addEventListener('online', maybeCalibrate);

  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (e.code === 'Space') {
      if (e.repeat || guestLocked()) return;
      if (t && (t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && (t.type === 'checkbox' || t.type === 'text')))) return;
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
    if (document.hidden) return;
    maybeCalibrate();
    if (sess && running) reanchor();
    else if (running) scheduler();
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
  loadTrim();
  const urlCode = new URLSearchParams(location.search).get('session');
  if (urlCode) {
    joinCodeField.value = urlCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LEN);
    pendingJoinCode = joinCodeField.value || null;
  }
  renderSession();
  initFirebase();
  renderPractice();
  renderAuto();
  setInterval(() => {
    renderPractice();
    renderAuto();
    if (sess && !sess.isHost && hostGoneAt && running && Date.now() - hostGoneAt > HOST_GRACE_MS) {
      pausedByHost = true;
      localStop();
      showToast('Ведущий отключился — сессия на паузе', null);
    }
    leadInEl.hidden = !(sess && running && serverNowMs() < sess.state.startAtServerMs);
  }, UI_EVERY_MS);
})();