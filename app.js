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
      sub: { f: 800, gain: 0.13, dur: 0.03 },
    },
    beep: {
      attack: 0.005,
      accent: { f: 1320, gain: 0.5, dur: 0.09 },
      beat: { f: 880, gain: 0.32, dur: 0.07 },
      sub: { f: 660, gain: 0.07, dur: 0.05 },
    },
    wood: {
      attack: 0.002,
      accent: { f: 1050, gain: 0.8, dur: 0.06 },
      beat: { f: 800, gain: 0.5, dur: 0.05 },
      sub: { f: 620, gain: 0.11, dur: 0.04 },
    },
    cowbell: {
      attack: 0.002,
      accent: { f: 800, gain: 0.55, dur: 0.3 },
      beat: { f: 640, gain: 0.35, dur: 0.22 },
      sub: { f: 520, gain: 0.08, dur: 0.16 },
    },
  };
  const VOICE_ORDER = ['click', 'beep', 'wood', 'cowbell'];
  const VOICE_NAMES = { click: 'Клик', beep: 'Бип', wood: 'Вудблок', cowbell: 'Ковбелл' };
  const LS_SESSION = 'metronome.practice.session';
  const LS_TOTAL = 'metronome.practice.total';
  const LS_AUTO = 'metronome.auto';
  const LS_SOUND = 'metronome.sound';
  const VOL_DEFAULT = 80;
  const SAVE_EVERY_MS = 5000;
  const UI_EVERY_MS = 500;
  const TOAST_MS = 5000;
  const LS_POLY = 'metronome.poly';
  const POLY_COLORS = ['#fbbf24', '#22d3ee', '#e879f9', '#4ade80', '#60a5fa', '#fb923c'];
  const POLY_TONES = [800, 1000, 1200, 1400, 1600, 1800];
  const POLY_MAX = 6;
  const POLY_N_MIN = 2;
  const POLY_N_MAX = 12;
  const POLY_COIN_S = 0.005;
  const POLY_LCM_CAP = 84;
  const POLY_MOVE_S = 0.1;
  const POLY_TRAIL_S = 0.3;
  const POLY_TRAIL_ACCENT_S = 0.45;
  const KIT_MAX = 12;
  const SAMPLE_MAX_BYTES = 5 * 1024 * 1024;
  const SAMPLE_MAX_S = 2;
  const SAMPLE_FADE_S = 0.005;
  const SAMPLE_PEAK = 0.9;
  const IDB_NAME = 'metronome-samples';
  const IDB_STORE = 'samples';

  const bpmDisplay = document.getElementById('bpmDisplay');
  const pulseRing = document.getElementById('pulseRing');
  const beatsEl = document.getElementById('beats');
  const slider = document.getElementById('bpmSlider');
  const numberField = document.getElementById('bpmNumber');
  const meterSelect = document.getElementById('meter');
  const accentPreset = document.getElementById('accentPreset');
  const subdivSelect = document.getElementById('subdiv');
  const subdivHint = document.getElementById('subdivHint');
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
  const modeNormalBtn = document.getElementById('modeNormal');
  const modePolyBtn = document.getElementById('modePoly');
  const polySceneEl = document.getElementById('polyScene');
  const polyPanelEl = document.getElementById('polyPanel');
  const polyCanvas = document.getElementById('polyCanvas');
  const polyCtx2d = polyCanvas.getContext('2d');
  const polyLegendEl = document.getElementById('polyLegend');
  const polyTipEl = document.getElementById('polyTip');
  const polyPickEl = document.getElementById('polyPick');
  const polyCoinEl = document.getElementById('polyCoin');
  const polyCycleInfoEl = document.getElementById('polyCycleInfo');
  const polyLayersEl = document.getElementById('polyLayers');
  const polyAddBtn = document.getElementById('polyAdd');
  const polyLcmToggle = document.getElementById('polyLcm');
  const polyTrailsToggle = document.getElementById('polyTrails');
  const polyResetBtn = document.getElementById('polyReset');
  const modelRhythmBtn = document.getElementById('modelRhythm');
  const modelMeterBtn = document.getElementById('modelMeter');
  const polyMeetInfoEl = document.getElementById('polyMeetInfo');
  const voiceCustomSelect = document.getElementById('voiceCustom');
  const sampleDropEl = document.getElementById('sampleDrop');
  const sampleFileInput = document.getElementById('sampleFile');
  const sampleListEl = document.getElementById('sampleList');
  const sampleClearBtn = document.getElementById('sampleClear');

  let bpm = 120;
  let beatsPerMeasure = 4;
  let accents = [true, false, false, false];
  let running = false;
  let volume = VOL_DEFAULT;
  let muted = false;
  let voice = 'click';
  let subdiv = 1;

  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let nextNoteTime = 0;
  let nextBeat = 0;
  const activeClicks = [];
  const visualQueue = [];
  let dots = [];
  let subDots = [];
  let subDotPulses = [];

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

  let polyMode = false;
  let polyModel = 'rhythm';
  let polyLayers = [];
  let polyLcmOn = false;
  let polyTrailsOn = true;
  let polyIdSeq = 0;
  let polyCycleStart = 0;
  let polyCycleT = 2;
  let polyCycleSeq = 0;
  let polyRafId = null;
  let polyVis = null;
  let polySize = { w: 300, dpr: 1 };
  let polyHover = null;
  let polyVertexCache = { key: '', verts: [] };
  const polyQueue = [];
  const polyScheduled = [];
  let pmBeatTime = 0;
  let pmBeatIdx = 0;
  let pmWindowIdx = -1;
  let pmWindowStart = 0;
  let pmWindowBeats = 12;

  let kits = [];
  let kitIdSeq = 0;
  let idbPromise = null;
  let idbFailed = false;
  let sampleTarget = null;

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

  function playVoice(id, kind, time, opts) {
    const o = opts || {};
    // В синк-режиме киты не используются: ниже форсируется синк-тембр.
    if (syncMode === 'off') {
      const kit = kitOf(id);
      if (kit) {
        playKit(kit, kind, time, o);
        return;
      }
    }
    let v = VOICES[id] || VOICES.click;
    let p = v[kind] || v.beat;
    if (syncMode !== 'off') {
      // Синк-тембр: хост 1000 Гц, ведомый — свой тон; акцент вдвое громче обычного.
      id = 'click';
      v = { attack: 0.002 };
      p = { f: syncMode === 'host' ? HOST_SYNC_F : ownTone, gain: kind === 'accent' ? 0.7 : 0.35, dur: 0.05 };
    } else if (o.f) {
      p = { f: o.f, gain: p.gain, dur: p.dur };
    }
    const dest = o.dest || master;
    const stopAt = time + p.dur + 0.02;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(p.gain, time + v.attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + p.dur);
    gain.connect(dest);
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
        ng.connect(dest);
        noise.start(time);
        noise.stop(time + 0.03);
        sources.push(noise);
        nodes.push(bp, ng, noise);
      }
    }

    const rec = { sources, gain, nodes, layerId: o.layerId || null };
    activeClicks.push(rec);
    sources[0].onended = () => {
      for (const n of nodes) n.disconnect();
      const i = activeClicks.indexOf(rec);
      if (i !== -1) activeClicks.splice(i, 1);
    };
  }

  function playKit(kit, kind, time, o) {
    const useAccent = kind === 'accent' && kit.accentBuffer;
    const buf = useAccent ? kit.accentBuffer : kit.buffer;
    if (!buf) return;
    // Нет акцент-слота — обычный сэмпл звучит громче; саб-удар — тише (~0.22 от обычного).
    const level = kind === 'accent' ? (useAccent ? 0.9 : 1.0) : kind === 'sub' ? 0.15 : 0.7;
    const dur = buf.duration;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(level, time + Math.min(0.002, dur / 2));
    gain.gain.setValueAtTime(level, time + Math.max(dur / 2, dur - SAMPLE_FADE_S));
    gain.gain.linearRampToValueAtTime(0, time + dur);
    gain.connect(o.dest || master);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 1;
    src.connect(gain);
    src.start(time);
    src.stop(time + dur + 0.02);
    const rec = { sources: [src], gain, nodes: [gain, src], layerId: o.layerId || null };
    activeClicks.push(rec);
    src.onended = () => {
      gain.disconnect();
      src.disconnect();
      const i = activeClicks.indexOf(rec);
      if (i !== -1) activeClicks.splice(i, 1);
    };
    if (debug) console.log('[sample]', kit.name, useAccent ? 'accent' : kind, 't', time.toFixed(4));
  }

  // В акустическом синк-режиме деление принудительно 1: детектор onset'ов не должен путаться.
  function effectiveSubdiv() {
    return syncMode === 'off' ? subdiv : 1;
  }

  const dbgCounts = { beat: 0, accent: 0, sub: 0, polySub: 0 };

  function scheduleClick(beat, time) {
    const accent = Boolean(accents[beat]);
    playVoice(voice, accent ? 'accent' : 'beat', time);
    visualQueue.push({ kind: 'beat', beat, time, accent });
    if (debug) dbgCounts[accent ? 'accent' : 'beat']++;
    const sub = effectiveSubdiv();
    if (sub > 1) {
      const spb = 60 / bpm;
      for (let k = 1; k < sub; k++) {
        const ts = time + (k * spb) / sub;
        playVoice(voice, 'sub', ts);
        visualQueue.push({ kind: 'sub', beat, k, time: ts });
        if (debug) {
          dbgCounts.sub++;
          console.log('[sub] kind=sub parent=beat beat', beat, 'k', k, 'layer', '-', 'audible', true, 't', ts.toFixed(4));
        }
      }
    }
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
    if (pcActive) {
      scheduleConstructor(horizon);
      return;
    }
    if (polyMode) {
      schedulePoly(horizon);
      autoTick();
      return;
    }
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

  function pulseSubDot(beat, k) {
    const group = subDots[beat];
    if (!group) return;
    const el = group[k - 1];
    if (!el) return;
    el.classList.add('hit');
    subDotPulses.push({ el, until: ctx.currentTime + 0.12 });
  }

  function expireSubDots(now) {
    for (let i = subDotPulses.length - 1; i >= 0; i--) {
      if (now >= subDotPulses[i].until) {
        subDotPulses[i].el.classList.remove('hit');
        subDotPulses.splice(i, 1);
      }
    }
  }

  function clearSubDots() {
    for (const g of subDots) for (const el of g) el.classList.remove('hit');
    subDotPulses = [];
  }

  function visualLoop() {
    if (!running) return;
    const now = ctx.currentTime;
    let due = null;
    while (visualQueue.length && visualQueue[0].time <= now) {
      const ev = visualQueue.shift();
      if (ev.kind === 'sub') pulseSubDot(ev.beat, ev.k);
      else due = ev;
    }
    if (due) renderBeat(due.beat, due.accent);
    expireSubDots(now);
    requestAnimationFrame(visualLoop);
  }

  async function start() {
    ensureAudio();
    try { await ctx.resume(); } catch (err) { /* контекст может быть недоступен */ }
    if (running) return;
    running = true;
    timerOnPlay();
    visualQueue.length = 0;
    if (pcActive) {
      startConstructor();
    } else if (polyMode) {
      startPolyGrid();
    } else {
      nextBeat = 0;
      nextNoteTime = ctx.currentTime + 0.06;
      startTimer();
      scheduler();
      requestAnimationFrame(visualLoop);
    }
    updateTransport();
  }

  function startPolyGrid() {
    polyScheduled.length = 0;
    polyQueue.length = 0;
    for (const l of polyLayers) {
      if (l.pendingN !== null) { l.n = l.pendingN; l.pendingN = null; }
      l.nextIdx = 0;
      l.startSeq = 0;
    }
    resetPolyVis();
    if (polyModel === 'meter') {
      pmBeatTime = ctx.currentTime + 0.06;
      pmBeatIdx = 0;
      pmWindowIdx = -1;
      pmWindowStart = pmBeatTime;
      pmWindowBeats = Math.max(1, polyLcm());
    } else {
      polyCycleStart = ctx.currentTime + 0.06;
      polyCycleT = beatsPerMeasure * 60 / bpm;
      polyCycleSeq = 0;
      polyQueue.push({ kind: 'cycle', time: polyCycleStart, T: polyCycleT, seq: 0 });
    }
    startTimer();
    scheduler();
    startPolyLoop();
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
    clearSubDots();
    pulseRing.classList.remove('pulse', 'pulse-accent');
    if (polyMode && polyVis) {
      for (const m of polyVis.markers.values()) m.trail.length = 0;
      polyVis.frozenNow = ctx ? ctx.currentTime : 0;
    }
    if (pcActive) pcUpdatePlayhead();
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
    if (polyMode) renderPolyMeta();
    if (pcActive) pcSyncSelected();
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
    subDots = [];
    subDotPulses = [];
    const sub = effectiveSubdiv();
    for (let i = 0; i < beatsPerMeasure; i++) {
      const d = document.createElement('button');
      d.type = 'button';
      d.className = 'beat';
      d.addEventListener('click', () => toggleAccent(i));
      beatsEl.appendChild(d);
      dots.push(d);
      const group = [];
      for (let k = 1; k < sub; k++) {
        const s = document.createElement('span');
        s.className = 'beat-sub';
        s.setAttribute('aria-hidden', 'true');
        beatsEl.appendChild(s);
        group.push(s);
      }
      subDots.push(group);
    }
    syncDots();
  }

  function toggleAccent(i) {
    accents[i] = !accents[i];
    accentPreset.value = 'custom';
    syncDots();
    pcSyncSelected();
  }

  function applyAccentPreset(preset) {
    if (preset !== 'custom') {
      accents = accents.map((_, i) => preset === 'all' || (preset === 'first' && i === 0));
    }
    syncDots();
    pcSyncSelected();
  }

  function applyGrouping(key) {
    const idxs = GROUPINGS[key];
    accents = accents.map((_, i) => idxs.includes(i));
    accentPreset.value = 'custom';
    syncDots();
    pcSyncSelected();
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
    voiceCustomSelect.value = kitOf(voice) ? voice : '';
  }

  function setVoice(id, preview) {
    if (!VOICES[id] && !kitOf(id)) return;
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
      voice = VOICES[raw.voice] || (typeof raw.voice === 'string' && raw.voice.indexOf('kit:') === 0) ? raw.voice : 'click';
      subdiv = Math.round(clampNum(raw.subdiv, 1, 4, 1));
    } catch (err) { /* останутся дефолты */ }
  }

  function persistSound() {
    if (pcActive) { pcSyncSelected(); return; }
    lsSet(LS_SOUND, JSON.stringify({ volume, muted, voice, subdiv }));
  }

  function resetSettings() {
    if (pcActive) {
      const sec = pcSelectedSection();
      if (sec) {
        const fresh = Logic.normalizeSection({ id: sec.id, name: sec.name }, 4);
        Object.assign(sec, fresh);
        pcLoadSectionToControls(sec);
        pcPersist();
        pcRenderTable();
      }
      showToast('Секция сброшена к дефолтам', null);
      return;
    }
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
    subdiv = 1;
    subdivSelect.value = '1';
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
    if (polyMode) renderPolyMeta();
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
    if (pcActive || !autoEnabled || autoCapReached || !running) return;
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
    if (pcActive) {
      autoFieldsEl.classList.add('disabled');
      autoToggleEl.disabled = true;
      autoNField.disabled = true;
      autoMField.disabled = true;
      autoCapField.disabled = true;
      autoBadgeEl.hidden = true;
      autoStatusEl.textContent = 'ramp живёт в секциях';
      autoProgressEl.style.width = '0%';
      return;
    }
    autoToggleEl.disabled = followLocked();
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
    subdivSelect.disabled = syncMode !== 'off';
    subdivHint.hidden = syncMode === 'off';
    buildBeats();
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
    if (pcActive) {
      pcExit();
      showToast('Конструктор выключен — синхронизация', null);
    }
    if (polyMode) {
      exitPoly();
      showToast('Полиритм выключен — синхронизация', null);
    }
    stopSync(true);
    syncMode = 'host';
    setSyncStatus('ведущий: 1000 Гц', 'good');
    updateSyncControls();
  }

  async function startFollow() {
    if (pcActive) {
      pcExit();
      showToast('Конструктор выключен — синхронизация', null);
    }
    if (polyMode) {
      exitPoly();
      showToast('Полиритм выключен — синхронизация', null);
    }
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
    if (polyMode) renderPolyMeta();
    pcSyncSelected();
  });

  accentPreset.addEventListener('change', () => applyAccentPreset(accentPreset.value));

  subdivSelect.addEventListener('change', () => {
    subdiv = Math.round(clampNum(subdivSelect.value, 1, 4, 1));
    subdivSelect.value = String(subdiv);
    persistSound();
    buildBeats();
  });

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

  // --- Полиритм: слои-многоугольники на общем цикле T = beatsPerMeasure * 60 / bpm ---

  function makePolyLayer(n, opts) {
    const o = opts || {};
    const nn = Math.round(clampNum(n, POLY_N_MIN, POLY_N_MAX, 4));
    const src = Array.isArray(o.accents) && o.accents.length ? o.accents : null;
    return {
      id: ++polyIdSeq,
      n: nn,
      pendingN: null,
      voice: VOICES[o.voice] || (typeof o.voice === 'string' && o.voice.indexOf('kit:') === 0) ? o.voice : 'click',
      gain: Math.round(clampNum(o.gain, 0, 100, 80)),
      mute: Boolean(o.mute),
      solo: Boolean(o.solo),
      subdiv: Math.round(clampNum(o.subdiv, 1, 4, 1)),
      filter: o.filter === 'strong' || o.filter === 'weak' ? o.filter : (o.strongOnly ? 'strong' : 'all'),
      accents: Array.from({ length: nn }, (_, i) => (src ? Boolean(src[i]) : i === 0)),
      nextIdx: 0,
      startSeq: 0,
      gainNode: null,
    };
  }

  function defaultPolyLayers() {
    return [makePolyLayer(4), makePolyLayer(3)];
  }

  function loadPoly() {
    let enabled = false;
    try {
      const raw = JSON.parse(localStorage.getItem(LS_POLY) || '{}');
      polyLcmOn = Boolean(raw.lcm);
      polyTrailsOn = raw.trails !== false;
      polyModel = raw.model === 'meter' ? 'meter' : 'rhythm';
      const arr = Array.isArray(raw.layers) ? raw.layers.slice(0, POLY_MAX) : [];
      polyLayers = arr.map((l) => makePolyLayer(l && l.n, l || {}));
      enabled = Boolean(raw.enabled);
    } catch (err) { /* останутся дефолты */ }
    if (!polyLayers.length) polyLayers = defaultPolyLayers();
    polyLcmToggle.checked = polyLcmOn;
    polyTrailsToggle.checked = polyTrailsOn;
    modelRhythmBtn.setAttribute('aria-pressed', String(polyModel === 'rhythm'));
    modelMeterBtn.setAttribute('aria-pressed', String(polyModel === 'meter'));
    if (enabled) enterPoly();
  }

  function persistPoly() {
    if (pcActive) { pcSyncPolySnapshot(); return; }
    lsSet(LS_POLY, JSON.stringify({
      enabled: polyMode,
      model: polyModel,
      lcm: polyLcmOn,
      trails: polyTrailsOn,
      layers: polyLayers.map((l) => {
        const n = l.pendingN === null ? l.n : l.pendingN;
        return {
          n,
          voice: l.voice,
          gain: l.gain,
          mute: l.mute,
          solo: l.solo,
          subdiv: l.subdiv,
          filter: l.filter,
          accents: Array.from({ length: n }, (_, i) => Boolean(l.accents[i])),
        };
      }),
    }));
  }

  function enterPoly() {
    if (pcActive || polyMode) return;
    if (syncMode !== 'off') {
      showToast('Полиритм недоступен при синхронизации — сначала «Стоп синхронизации»', null);
      return;
    }
    if (running) stop();
    polyMode = true;
    document.body.classList.add('poly-on');
    modeNormalBtn.setAttribute('aria-pressed', 'false');
    modePolyBtn.setAttribute('aria-pressed', 'true');
    polySceneEl.hidden = false;
    polyPanelEl.hidden = false;
    buildPolyRows();
    renderPolyMeta();
    resetPolyVis();
    sizePolyCanvas();
    startPolyLoop();
    persistPoly();
  }

  function exitPoly() {
    if (pcActive || !polyMode) return;
    if (running) stop();
    polyMode = false;
    document.body.classList.remove('poly-on');
    modeNormalBtn.setAttribute('aria-pressed', 'true');
    modePolyBtn.setAttribute('aria-pressed', 'false');
    polySceneEl.hidden = true;
    polyPanelEl.hidden = true;
    stopPolyLoop();
    for (const l of polyLayers) {
      if (l.gainNode) { l.gainNode.disconnect(); l.gainNode = null; }
    }
    polyQueue.length = 0;
    polyScheduled.length = 0;
    polyHover = null;
    polyCanvas.style.cursor = '';
    polyTipEl.hidden = true;
    hidePolyPick();
    persistPoly();
  }

  function layerTarget(l) {
    const anySolo = polyLayers.some((x) => x.solo);
    return l.mute || (anySolo && !l.solo) ? 0 : l.gain / 100;
  }

  function ensureLayerGain(l) {
    if (!l.gainNode) {
      l.gainNode = ctx.createGain();
      l.gainNode.gain.value = layerTarget(l);
      l.gainNode.connect(master);
    }
    return l.gainNode;
  }

  function applyLayerGains() {
    if (!ctx) return;
    for (const l of polyLayers) {
      if (l.gainNode) l.gainNode.gain.setTargetAtTime(layerTarget(l), ctx.currentTime, 0.02);
    }
  }

  function schedulePoly(horizon) {
    const now = ctx.currentTime;
    // В фоне rAF не работает: устаревшие визуальные события гасим, цикл-события применяем сразу.
    for (let i = polyQueue.length - 1; i >= 0; i--) {
      if (polyQueue[i].time < now - 0.1) {
        const ev = polyQueue.splice(i, 1)[0];
        if (ev.kind === 'cycle' || ev.kind === 'window') applyPolyEvent(ev, now);
      }
    }
    if (polyModel === 'meter') {
      scheduleMeter(horizon);
      return;
    }
    while (polyCycleStart + polyCycleT <= horizon) {
      drainPolyCycle(horizon);
      polyCycleStart += polyCycleT;
      polyCycleT = beatsPerMeasure * 60 / bpm;
      polyCycleSeq++;
      polyScheduled.length = 0;
      for (const l of polyLayers) {
        if (l.pendingN !== null) { l.n = l.pendingN; l.pendingN = null; }
        l.nextIdx = 0;
      }
      polyQueue.push({ kind: 'cycle', time: polyCycleStart, T: polyCycleT, seq: polyCycleSeq });
      if (debug) console.log('[poly] cycle', polyCycleSeq, 'T', polyCycleT.toFixed(3));
    }
    drainPolyCycle(horizon);
  }

  function drainPolyCycle(horizon) {
    for (let k = 0; k < polyLayers.length; k++) {
      const l = polyLayers[k];
      if (l.startSeq > polyCycleSeq) continue;
      while (l.nextIdx < l.n) {
        const j = l.nextIdx;
        const t = polyCycleStart + (j * polyCycleT) / l.n;
        if (t >= horizon) break;
        schedulePolyClick(k, l, j, t);
        schedulePolySubs(k, l, j, t, polyCycleT / l.n);
        l.nextIdx++;
      }
    }
  }

  // Сабы слоя — между его вершинами; слышимость наследуется от родительской доли.
  function schedulePolySubs(k, l, j, t, span) {
    const sub = l.subdiv;
    if (sub <= 1) return;
    const accent = Boolean(l.accents[j]);
    const audible = l.filter === 'all' || (l.filter === 'strong' ? accent : !accent);
    const tone = POLY_TONES[k % POLY_TONES.length];
    for (let s = 1; s < sub; s++) {
      const ts = t + (s * span) / sub;
      if (audible) {
        playVoice(l.voice, 'sub', ts, { f: tone, dest: ensureLayerGain(l), layerId: l.id });
        if (debug) dbgCounts.polySub++;
      }
      polyQueue.push({ kind: 'sub', layerId: l.id, k, j, s, n: l.n, subdiv: sub, time: ts, accent, audible });
      if (debug) {
        console.log('[poly] kind=sub layer', k + 1, 'parent', j, 's', s, 'filter=' + l.filter, 'audible=' + audible, 't', ts.toFixed(4));
      }
    }
  }

  function schedulePolyClick(k, l, j, t, beatIdx) {
    const accent = Boolean(l.accents[j]);
    // Единая точка фильтра для обеих моделей и обоих путей звука (синт и BufferSource):
    // заглушённый клик не создаёт звуковых узлов вообще.
    const audible = l.filter === 'all' || (l.filter === 'strong' ? accent : !accent);
    if (audible) {
      const tone = POLY_TONES[k % POLY_TONES.length];
      playVoice(l.voice, accent ? 'accent' : 'beat', t, {
        f: accent ? tone * 1.5 : tone,
        dest: ensureLayerGain(l),
        layerId: l.id,
      });
      if (debug) dbgCounts[accent ? 'accent' : 'beat']++;
    }
    polyQueue.push({ kind: 'click', layerId: l.id, k, j, n: l.n, time: t, accent, audible, beat: beatIdx });
    if (polyModel === 'rhythm' && audible) {
      for (const s of polyScheduled) {
        if (s.layerId === l.id) continue;
        if (Math.abs(s.time - t) <= POLY_COIN_S) {
          const frac = (t - polyCycleStart) / polyCycleT;
          polyQueue.push({ kind: 'coin', time: t, frac, ids: [s.layerId, l.id] });
          if (debug) console.log('[poly] coincidence cycle', polyCycleSeq, 'layers', s.k + 1, k + 1, 't', t.toFixed(4));
        }
      }
      polyScheduled.push({ layerId: l.id, k, j, time: t });
    }
    if (debug) console.log('[poly] click layer', k + 1, 'j', j, 't', t.toFixed(4), accent ? 'accent' : 'beat', 'filter=' + l.filter, 'audible=' + audible);
    return audible;
  }

  function scheduleMeter(horizon) {
    // Полиметр: общий темп, каждый слой кликает на каждом мастере-бите;
    // сильные доли встречаются каждые LCM(n_k) долей.
    while (pmBeatTime < horizon) {
      const b = pmBeatIdx;
      const m = Math.max(1, polyLcm());
      if (b % m === 0) {
        pmWindowIdx++;
        pmWindowStart = pmBeatTime;
        pmWindowBeats = m;
        polyQueue.push({ kind: 'window', time: pmBeatTime, beats: m, idx: pmWindowIdx });
        if (debug) console.log('[poly] window', pmWindowIdx, 'beats', m, 'T', ((m * 60) / bpm).toFixed(3));
      }
      const accented = [];
      for (let k = 0; k < polyLayers.length; k++) {
        const l = polyLayers[k];
        const j = b % l.n;
        const accent = Boolean(l.accents[j]);
        if (schedulePolyClick(k, l, j, pmBeatTime, b) && accent) accented.push(k);
        schedulePolySubs(k, l, j, pmBeatTime, 60 / bpm);
      }
      if (accented.length >= 2) {
        polyQueue.push({ kind: 'meeting', time: pmBeatTime, ks: accented, beat: b, window: pmWindowIdx });
        if (debug) console.log('[poly] meeting window', pmWindowIdx, 'beat', b, 'layers', accented.map((k) => k + 1).join(','), 't', pmBeatTime.toFixed(4));
      }
      pmBeatIdx++;
      pmBeatTime += 60 / bpm;
    }
  }

  function restartPolyGrid() {
    if (!ctx) return;
    cancelPendingClicks();
    polyScheduled.length = 0;
    polyQueue.length = 0;
    for (const l of polyLayers) {
      if (l.pendingN !== null) { l.n = l.pendingN; l.pendingN = null; }
      l.nextIdx = 0;
    }
    resetPolyVis();
    if (polyModel === 'meter') {
      pmBeatTime = ctx.currentTime + 0.06;
      pmBeatIdx = 0;
      pmWindowIdx = -1;
      pmWindowStart = pmBeatTime;
      pmWindowBeats = Math.max(1, polyLcm());
      for (const l of polyLayers) l.startSeq = 0;
    } else {
      polyCycleStart = ctx.currentTime + 0.06;
      polyCycleT = beatsPerMeasure * 60 / bpm;
      polyCycleSeq++;
      for (const l of polyLayers) l.startSeq = polyCycleSeq;
      polyQueue.push({ kind: 'cycle', time: polyCycleStart, T: polyCycleT, seq: polyCycleSeq });
    }
    scheduler();
  }

  function setPolyModel(model) {
    if (polyModel === model) return;
    polyModel = model;
    modelRhythmBtn.setAttribute('aria-pressed', String(model === 'rhythm'));
    modelMeterBtn.setAttribute('aria-pressed', String(model === 'meter'));
    if (running) restartPolyGrid();
    else resetPolyVis();
    renderPolyMeta();
    persistPoly();
  }

  function addPolyLayer() {
    if (polyLayers.length >= POLY_MAX) {
      showToast('Максимум ' + POLY_MAX + ' слоёв', null);
      return;
    }
    const l = makePolyLayer(polyLayers.length === 0 ? 4 : 3);
    l.startSeq = running && polyModel === 'rhythm' ? polyCycleSeq + 1 : 0;
    polyLayers.push(l);
    buildPolyRows();
    renderPolyMeta();
    persistPoly();
  }

  function removePolyLayer(id) {
    const i = polyLayers.findIndex((l) => l.id === id);
    if (i === -1) return;
    const l = polyLayers[i];
    polyLayers.splice(i, 1);
    if (ctx) {
      const now = ctx.currentTime;
      for (let j = activeClicks.length - 1; j >= 0; j--) {
        const rec = activeClicks[j];
        if (rec.layerId !== id) continue;
        try {
          rec.gain.gain.cancelScheduledValues(now);
          rec.gain.gain.setTargetAtTime(0, now, 0.005);
        } catch (err) { /* узел уже остановлен */ }
        for (const s of rec.sources) {
          try { s.stop(now + 0.03); } catch (err) { /* источник уже остановлен */ }
        }
        activeClicks.splice(j, 1);
      }
    }
    if (l.gainNode) { l.gainNode.disconnect(); l.gainNode = null; }
    for (let j = polyQueue.length - 1; j >= 0; j--) {
      if (polyQueue[j].layerId === id) polyQueue.splice(j, 1);
    }
    for (let j = polyScheduled.length - 1; j >= 0; j--) {
      if (polyScheduled[j].layerId === id) polyScheduled.splice(j, 1);
    }
    if (polyVis) polyVis.markers.delete(id);
    buildPolyRows();
    renderPolyMeta();
    persistPoly();
  }

  function setLayerN(l, value) {
    const n = Math.round(clampNum(value, POLY_N_MIN, POLY_N_MAX, l.n));
    const cur = l.pendingN === null ? l.n : l.pendingN;
    if (n === cur) return;
    l.accents = Array.from({ length: n }, (_, j) => Boolean(l.accents[j]));
    if (polyModel === 'meter') {
      // В полиметре клик на каждом бите — смена n меняет только цикл/акценты, без сбоев.
      l.n = n;
      l.pendingN = null;
    } else {
      // Новое число долей вступает со следующего цикла — без дыр и двойных ударов.
      l.pendingN = n === l.n ? null : n;
    }
    buildPolyRows();
    renderPolyMeta();
    persistPoly();
  }

  function applyPolyPreset(a, b) {
    polyLayers = [makePolyLayer(a), makePolyLayer(b)];
    if (running) restartPolyGrid();
    else resetPolyVis();
    buildPolyRows();
    renderPolyMeta();
    persistPoly();
  }

  function resetPolyConfig() {
    polyLayers = defaultPolyLayers();
    polyLcmOn = false;
    polyTrailsOn = true;
    polyLcmToggle.checked = false;
    polyTrailsToggle.checked = true;
    if (running) restartPolyGrid();
    else resetPolyVis();
    buildPolyRows();
    renderPolyMeta();
    persistPoly();
    showToast('Полиритм сброшен', null);
  }

  function gcd(a, b) {
    while (b) { const t = a % b; a = b; b = t; }
    return a;
  }

  function polyLcm() {
    let m = 1;
    for (const l of polyLayers) {
      const n = l.pendingN === null ? l.n : l.pendingN;
      m = (m / gcd(m, n)) * n;
    }
    return m;
  }

  function accentPresetOf(accents) {
    if (accents.every(Boolean)) return 'all';
    if (accents.every((a) => !a)) return 'none';
    if (accents[0] && accents.slice(1).every((a) => !a)) return 'first';
    return 'custom';
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function updateSilenceHint(l, row) {
    const el = row.querySelector('.poly-silence');
    if (!el) return;
    const any = l.accents.some(Boolean);
    const all = l.accents.every(Boolean);
    el.hidden = !((l.filter === 'strong' && !any) || (l.filter === 'weak' && all));
  }

  // Канвас -> строка слоя: мини-доли и пресет синхронны с правкой акцента по вершине.
  function syncAccentRow(l) {
    const row = polyLayersEl.querySelector('[data-id="' + l.id + '"]');
    if (!row) return;
    Array.from(row.querySelector('.poly-beats').children).forEach((d, j) => {
      d.classList.toggle('accent', Boolean(l.accents[j]));
      d.setAttribute('aria-pressed', String(Boolean(l.accents[j])));
    });
    row.querySelector('.poly-apreset').value = accentPresetOf(l.accents);
    updateSilenceHint(l, row);
  }

  function voiceOptionsHtml(selected) {
    let html = VOICE_ORDER.map((v) => '<option value="' + v + '"' + (v === selected ? ' selected' : '') + '>' + VOICE_NAMES[v] + '</option>').join('');
    for (const kit of kits) {
      html += '<option value="kit:' + kit.id + '"' + (selected === 'kit:' + kit.id ? ' selected' : '') + '>' + escapeHtml(kit.name) + '</option>';
    }
    html += '<option value="__load">+ Загрузить…</option>';
    return html;
  }

  function buildPolyRows() {
    polyLayersEl.textContent = '';
    polyLegendEl.textContent = '';
    polyAddBtn.disabled = polyLayers.length >= POLY_MAX;
    polyLayers.forEach((l, k) => {
      const color = POLY_COLORS[k % POLY_COLORS.length];
      const n = l.pendingN === null ? l.n : l.pendingN;
      const row = document.createElement('div');
      row.className = 'poly-layer';
      row.style.setProperty('--lc', color);
      row.dataset.id = String(l.id);
      row.innerHTML =
        '<div class="poly-top">' +
          '<span class="poly-chip"></span>' +
          '<div class="poly-stepper">' +
            '<button type="button" class="poly-step" data-d="-1" aria-label="Слой ' + (k + 1) + ': меньше долей">−</button>' +
            '<span class="poly-n">' + n + '</span>' +
            '<button type="button" class="poly-step" data-d="1" aria-label="Слой ' + (k + 1) + ': больше долей">+</button>' +
          '</div>' +
          '<select class="poly-subdiv" aria-label="Деление слоя ' + (k + 1) + '" title="Сабдивижены слоя: тихие удары между долями">' +
            [1, 2, 3, 4].map((s) => '<option value="' + s + '"' + (s === l.subdiv ? ' selected' : '') + '>×' + s + '</option>').join('') +
          '</select>' +
          '<span class="poly-implied"></span>' +
          '<select class="poly-voice" aria-label="Тембр слоя ' + (k + 1) + '">' +
            voiceOptionsHtml(l.voice) +
          '</select>' +
          '<button type="button" class="poly-toggle poly-mute" aria-pressed="' + l.mute + '" aria-label="Mute слоя ' + (k + 1) + '" title="Mute слоя">M</button>' +
          '<button type="button" class="poly-toggle poly-solo" aria-pressed="' + l.solo + '" aria-label="Solo слоя ' + (k + 1) + '" title="Solo слоя">S</button>' +
          '<div class="poly-filter" role="group" aria-label="Фильтр кликов слоя ' + (k + 1) + '">' +
            '<button type="button" class="poly-fbtn" data-f="all" aria-pressed="' + (l.filter === 'all') + '" title="Все клики слоя">Все</button>' +
            '<button type="button" class="poly-fbtn" data-f="strong" aria-pressed="' + (l.filter === 'strong') + '" title="Только сильные доли">А</button>' +
            '<button type="button" class="poly-fbtn" data-f="weak" aria-pressed="' + (l.filter === 'weak') + '" title="Только слабые доли">С</button>' +
          '</div>' +
          '<button type="button" class="poly-del" aria-label="Удалить слой ' + (k + 1) + '" title="Удалить слой">✕</button>' +
        '</div>' +
        '<div class="poly-bottom">' +
          '<input type="range" class="poly-gain" min="0" max="100" step="1" value="' + l.gain + '" aria-label="Громкость слоя ' + (k + 1) + '">' +
          '<select class="poly-apreset" aria-label="Пресет акцентов слоя ' + (k + 1) + '">' +
            '<option value="first">Первая</option>' +
            '<option value="all">Все</option>' +
            '<option value="none">Без</option>' +
            '<option value="custom">Свой</option>' +
          '</select>' +
          '<div class="poly-beats" role="group" aria-label="Акценты слоя ' + (k + 1) + '"></div>' +
          '<span class="poly-silence" hidden>слой молчит: нет подходящих долей</span>' +
        '</div>';
      row.querySelector('.poly-apreset').value = accentPresetOf(l.accents);

      row.querySelectorAll('.poly-step').forEach((b) => {
        b.addEventListener('click', () => {
          const cur = l.pendingN === null ? l.n : l.pendingN;
          setLayerN(l, cur + Number(b.dataset.d));
        });
      });

      const subSel = row.querySelector('.poly-subdiv');
      subSel.addEventListener('change', () => {
        l.subdiv = Math.round(clampNum(subSel.value, 1, 4, 1));
        subSel.value = String(l.subdiv);
        persistPoly();
      });

      const voiceSel = row.querySelector('.poly-voice');
      voiceSel.addEventListener('change', () => {
        if (voiceSel.value === '__load') {
          voiceSel.value = l.voice;
          openSamplePicker({ layer: l });
          return;
        }
        l.voice = VOICES[voiceSel.value] || kitOf(voiceSel.value) ? voiceSel.value : 'click';
        persistPoly();
        if (!muted) {
          ensureAudio();
          const tone = POLY_TONES[k % POLY_TONES.length];
          playVoice(l.voice, 'accent', ctx.currentTime + 0.01, { f: tone * 1.5, dest: ensureLayerGain(l), layerId: l.id });
        }
      });

      row.querySelectorAll('.poly-fbtn').forEach((b) => {
        b.addEventListener('click', () => {
          // Повторное нажатие активного возвращает «Все».
          l.filter = l.filter === b.dataset.f ? 'all' : b.dataset.f;
          row.querySelectorAll('.poly-fbtn').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.f === l.filter)));
          updateSilenceHint(l, row);
          persistPoly();
        });
      });
      updateSilenceHint(l, row);

      row.addEventListener('dragover', (e) => {
        e.preventDefault();
        row.classList.add('drop-hint');
      });
      row.addEventListener('dragleave', () => row.classList.remove('drop-hint'));
      row.addEventListener('drop', (e) => {
        e.preventDefault();
        row.classList.remove('drop-hint');
        const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) handleSampleFile(f, { layer: l });
      });

      const gainEl = row.querySelector('.poly-gain');
      gainEl.addEventListener('input', () => {
        l.gain = Math.round(clampNum(gainEl.value, 0, 100, l.gain));
        applyLayerGains();
        persistPoly();
      });

      const muteEl = row.querySelector('.poly-mute');
      muteEl.addEventListener('click', () => {
        l.mute = !l.mute;
        muteEl.setAttribute('aria-pressed', String(l.mute));
        applyLayerGains();
        persistPoly();
      });

      const soloEl = row.querySelector('.poly-solo');
      soloEl.addEventListener('click', () => {
        l.solo = !l.solo;
        soloEl.setAttribute('aria-pressed', String(l.solo));
        applyLayerGains();
        persistPoly();
      });

      row.querySelector('.poly-del').addEventListener('click', () => removePolyLayer(l.id));

      const apreset = row.querySelector('.poly-apreset');
      apreset.addEventListener('change', () => {
        if (apreset.value === 'custom') return;
        const nn = l.pendingN === null ? l.n : l.pendingN;
        l.accents = Array.from({ length: nn }, (_, j) => apreset.value === 'all' || (apreset.value === 'first' && j === 0));
        Array.from(row.querySelector('.poly-beats').children).forEach((d, j) => {
          d.classList.toggle('accent', l.accents[j]);
          d.setAttribute('aria-pressed', String(l.accents[j]));
        });
        updateSilenceHint(l, row);
        persistPoly();
      });

      const beatsBox = row.querySelector('.poly-beats');
      for (let j = 0; j < n; j++) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'poly-beat' + (l.accents[j] ? ' accent' : '');
        b.setAttribute('aria-pressed', String(Boolean(l.accents[j])));
        b.setAttribute('aria-label', 'Слой ' + (k + 1) + ', доля ' + (j + 1));
        b.addEventListener('click', () => {
          l.accents[j] = !l.accents[j];
          b.classList.toggle('accent', l.accents[j]);
          b.setAttribute('aria-pressed', String(l.accents[j]));
          apreset.value = 'custom';
          updateSilenceHint(l, row);
          persistPoly();
        });
        beatsBox.appendChild(b);
      }
      polyLayersEl.appendChild(row);

      const li = document.createElement('span');
      li.className = 'poly-legend-item';
      li.dataset.id = String(l.id);
      li.style.setProperty('--lc', color);
      li.innerHTML = '<i></i><b>' + n + '</b>';
      polyLegendEl.appendChild(li);
    });
  }

  function renderPolyMeta() {
    const T = beatsPerMeasure * 60 / bpm;
    const rows = polyLayersEl.children;
    const legend = polyLegendEl.children;
    polyLayers.forEach((l, k) => {
      const n = l.pendingN === null ? l.n : l.pendingN;
      const label = polyModel === 'meter'
        ? 'такт ' + n + ' долей · цикл ' + ((n * 60) / bpm).toFixed(2) + ' с'
        : Math.round(((n * 60) / T) * 10) / 10 + ' BPM';
      if (rows[k]) rows[k].querySelector('.poly-implied').textContent = label;
      if (legend[k]) legend[k].querySelector('b').textContent = String(n);
    });
    const m = polyLcm();
    if (polyModel === 'meter') {
      polyCycleInfoEl.textContent = 'общий старт каждые ' + m + ' долей = ' + ((m * 60) / bpm).toFixed(2) + ' с';
      polyMeetInfoEl.hidden = false;
      updateMeetCountdown();
    } else {
      polyCycleInfoEl.textContent = 'цикл ' + T.toFixed(2) + ' с' +
        (polyLcmOn ? ' · LCM ' + m + (m > POLY_LCM_CAP ? ' (сетка скрыта)' : '') : '');
      polyMeetInfoEl.hidden = true;
    }
  }

  function updateMeetCountdown() {
    if (!polyVis || polyModel !== 'meter') return;
    const m = Math.max(1, polyVis.windowBeats);
    const left = m - (polyVis.beatIdx % m);
    polyMeetInfoEl.textContent = 'до встречи: ' + left + ' долей';
  }

  function coinLabel(n) {
    return (polyModel === 'meter' ? 'Встреч сильных за окно: ' : 'Совпадений за цикл: ') + n;
  }

  function sizePolyCanvas() {
    const w = polyCanvas.clientWidth || 300;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    polyCanvas.width = Math.round(w * dpr);
    polyCanvas.height = Math.round(w * dpr);
    polySize = { w, dpr };
  }

  function resetPolyVis() {
    polyVis = {
      cycleStart: 0,
      cycleT: beatsPerMeasure * 60 / bpm,
      seq: -1,
      flashT: -1,
      coins: 0,
      windowBeats: Math.max(1, polyLcm()),
      windowIdx: -1,
      beatIdx: 0,
      lastBeat: null,
      frozenNow: null,
      markers: new Map(),
      effects: [],
    };
    for (const l of polyLayers) {
      polyVis.markers.set(l.id, { curJ: 0, prevJ: 0, moveT: -1, trail: [], n: l.n, accentUntil: -1 });
    }
    polyCoinEl.textContent = coinLabel(0);
    updateMeetCountdown();
  }

  function startPolyLoop() {
    if (polyRafId !== null) return;
    const loop = () => {
      polyRafId = null;
      if (!polyMode) return;
      renderPoly();
      polyRafId = requestAnimationFrame(loop);
    };
    polyRafId = requestAnimationFrame(loop);
  }

  function stopPolyLoop() {
    if (polyRafId !== null) {
      cancelAnimationFrame(polyRafId);
      polyRafId = null;
    }
  }

  function polyGeom() {
    const w = polySize.w;
    const cx = w / 2;
    const cy = w / 2;
    const ringR = w / 2 - 5;
    const maxR = ringR - 16;
    const minR = maxR * 0.34;
    const count = polyLayers.length;
    const radii = polyLayers.map((_, k) => (count > 1 ? maxR - ((maxR - minR) * k) / (count - 1) : maxR));
    return { cx, cy, ringR, maxR, minR, radii };
  }

  function vertexPos(g, k, j, n) {
    const a = -Math.PI / 2 + (Math.PI * 2 * j) / n;
    const r = g.radii[k] !== undefined ? g.radii[k] : g.maxR * 0.6;
    return { x: g.cx + r * Math.cos(a), y: g.cy + r * Math.sin(a), a };
  }

  // Позиция саб-удара s (1..subdiv-1) между вершинами j и j+1 на орбите слоя.
  function subVertexPos(g, k, j, s, n, subdiv) {
    const a = -Math.PI / 2 + (Math.PI * 2 * (j + s / subdiv)) / n;
    const r = g.radii[k] !== undefined ? g.radii[k] : g.maxR * 0.6;
    return { x: g.cx + r * Math.cos(a), y: g.cy + r * Math.sin(a) };
  }

  // Кэш вершин: пересчёт только при смене n/состава слоёв или размера канваса.
  function polyVertices() {
    const key = polySize.w + ':' + polyLayers.map((l) => l.id + '/' + l.n).join(',');
    if (polyVertexCache.key !== key) {
      const g = polyGeom();
      const verts = [];
      polyLayers.forEach((l, k) => {
        for (let j = 0; j < l.n; j++) {
          const p = vertexPos(g, k, j, l.n);
          verts.push({ k, j, x: p.x, y: p.y, id: l.id });
        }
      });
      polyVertexCache = { key, verts };
    }
    return polyVertexCache.verts;
  }

  function hitVertex(x, y, radius) {
    const verts = polyVertices();
    let best = null;
    let bestD = radius * radius;
    for (let i = 0; i < verts.length; i++) {
      const v = verts[i];
      const dx = v.x - x;
      const dy = v.y - y;
      const d = dx * dx + dy * dy;
      if (d <= bestD) { bestD = d; best = v; }
    }
    return best;
  }

  function toggleVertexAccent(v) {
    const l = polyLayers.find((x) => x.id === v.id);
    if (!l || v.j >= l.accents.length) return;
    l.accents[v.j] = !l.accents[v.j];
    syncAccentRow(l);
    persistPoly();
  }

  function hidePolyPick() {
    polyPickEl.hidden = true;
    polyPickEl.textContent = '';
  }

  function showPolyPick(near, x, y) {
    polyPickEl.textContent = '';
    const seen = new Set();
    for (const v of near) {
      if (seen.has(v.id)) continue;
      seen.add(v.id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'poly-pick-btn';
      b.style.setProperty('--lc', POLY_COLORS[v.k % POLY_COLORS.length]);
      b.textContent = 'Слой ' + (v.k + 1);
      b.addEventListener('click', () => {
        toggleVertexAccent(v);
        hidePolyPick();
      });
      polyPickEl.appendChild(b);
    }
    polyPickEl.hidden = false;
    const maxX = polySceneEl.clientWidth - polyPickEl.offsetWidth - 4;
    polyPickEl.style.left = Math.max(4, Math.min(x + 12, maxX)) + 'px';
    polyPickEl.style.top = Math.max(4, y + 12) + 'px';
  }

  function onPolyPointerMove(e) {
    if (!polyMode) return;
    const v = hitVertex(e.offsetX, e.offsetY, e.pointerType === 'touch' ? 22 : 16);
    const same = (polyHover === null && v === null) ||
      (polyHover !== null && v !== null && polyHover.id === v.id && polyHover.j === v.j);
    if (!same) {
      polyHover = v;
      polyCanvas.style.cursor = v ? 'pointer' : '';
      if (v) {
        polyTipEl.textContent = 'Слой ' + (v.k + 1) + ' · доля ' + (v.j + 1) + ' — клик переключает акцент';
        polyTipEl.hidden = false;
      } else {
        polyTipEl.hidden = true;
      }
    }
    if (v) {
      const maxX = polySceneEl.clientWidth - polyTipEl.offsetWidth - 4;
      polyTipEl.style.left = Math.max(4, Math.min(e.offsetX + 14, maxX)) + 'px';
      polyTipEl.style.top = (e.offsetY + 16) + 'px';
    }
  }

  function onPolyPointerUp(e) {
    if (!polyMode) return;
    const radius = e.pointerType === 'touch' ? 22 : 16;
    const x = e.offsetX;
    const y = e.offsetY;
    const r2 = radius * radius;
    const verts = polyVertices();
    let count = 0;
    let first = null;
    for (let i = 0; i < verts.length; i++) {
      const v = verts[i];
      const dx = v.x - x;
      const dy = v.y - y;
      if (dx * dx + dy * dy <= r2) {
        count++;
        if (!first) first = v;
      }
    }
    if (count === 0) { hidePolyPick(); return; }
    if (count === 1) {
      toggleVertexAccent(first);
      hidePolyPick();
      return;
    }
    // Общий старт: в радиусе несколько вершин — мини-выбор цвета слоя.
    const near = [];
    for (let i = 0; i < verts.length; i++) {
      const v = verts[i];
      const dx = v.x - x;
      const dy = v.y - y;
      if (dx * dx + dy * dy <= r2) near.push(v);
    }
    showPolyPick(near, x, y);
  }

  function hexToRgba(hex, alpha) {
    const r = parseInt(hex.slice(1, 3), 16);
    const gg = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return 'rgba(' + r + ', ' + gg + ', ' + b + ', ' + Math.max(0, Math.min(1, alpha)).toFixed(3) + ')';
  }

  function applyPolyEvent(ev, now) {
    if (!polyVis) return;
    if (ev.kind === 'cycle') {
      polyVis.cycleStart = ev.time;
      polyVis.cycleT = ev.T;
      polyVis.seq = ev.seq;
      polyVis.coins = 0;
      polyVis.flashT = ev.time;
      polyCoinEl.textContent = coinLabel(0);
      return;
    }
    if (ev.kind === 'window') {
      polyVis.windowBeats = ev.beats;
      polyVis.windowIdx = ev.idx;
      polyVis.coins = 0;
      polyVis.flashT = ev.time;
      polyCoinEl.textContent = coinLabel(0);
      updateMeetCountdown();
      return;
    }
    if (ev.kind === 'sub') {
      // Саб-удар: маленькое кольцо цвета слоя (или призрак, если родитель заглушён); маркер не трогаем.
      const k = polyLayers.findIndex((l) => l.id === ev.layerId);
      if (k === -1) return;
      const p = subVertexPos(polyGeom(), k, ev.j, ev.s, ev.n, ev.subdiv);
      const color = POLY_COLORS[k % POLY_COLORS.length];
      if (!ev.audible) {
        polyVis.effects.push({ type: 'ghost', x: p.x, y: p.y, t0: ev.time, color });
      } else {
        polyVis.effects.push({ type: 'pulse', x: p.x, y: p.y, t0: ev.time, color, accent: false, r0: 2, r1: 13, a0: 0.5, dur: 0.18 });
      }
      return;
    }
    if (ev.kind === 'click') {
      let m = polyVis.markers.get(ev.layerId);
      if (!m) {
        m = { curJ: ev.j, prevJ: ev.j, moveT: ev.time, trail: [], n: ev.n, accentUntil: -1 };
        polyVis.markers.set(ev.layerId, m);
      } else {
        m.prevJ = m.curJ;
        m.curJ = ev.j;
        m.moveT = ev.time;
        m.n = ev.n;
      }
      if (ev.beat !== undefined) {
        polyVis.beatIdx = ev.beat;
        polyVis.lastBeat = { time: ev.time, idx: ev.beat };
        updateMeetCountdown();
      }
      const k = polyLayers.findIndex((l) => l.id === ev.layerId);
      if (!ev.audible) {
        // Заглушённый фильтром удар: призрачный пульс без звука и вспышки, легенда молчит.
        if (k !== -1) {
          const p = vertexPos(polyGeom(), k, ev.j, ev.n);
          polyVis.effects.push({ type: 'ghost', x: p.x, y: p.y, t0: ev.time, color: POLY_COLORS[k % POLY_COLORS.length] });
        }
        return;
      }
      if (ev.accent) m.accentUntil = ev.time + POLY_TRAIL_ACCENT_S;
      if (k !== -1) {
        const p = vertexPos(polyGeom(), k, ev.j, ev.n);
        polyVis.effects.push({
          type: 'pulse', x: p.x, y: p.y, t0: ev.time,
          color: POLY_COLORS[k % POLY_COLORS.length], accent: ev.accent,
          r0: ev.accent ? 8 : 5, r1: ev.accent ? 48 : 31,
          a0: ev.accent ? 0.95 : 0.7, dur: ev.accent ? 0.4 : 0.25,
        });
      }
      const li = polyLegendEl.querySelector('[data-id="' + ev.layerId + '"]');
      if (li) {
        li.classList.remove('pulse', 'pulse-strong');
        void li.offsetWidth;
        li.classList.add(ev.accent ? 'pulse-strong' : 'pulse');
      }
      return;
    }
    if (ev.kind === 'coin') {
      polyVis.coins++;
      polyCoinEl.textContent = coinLabel(polyVis.coins);
      const g = polyGeom();
      const a = -Math.PI / 2 + Math.PI * 2 * ev.frac;
      const rs = ev.ids
        .map((id) => polyLayers.findIndex((l) => l.id === id))
        .filter((k) => k !== -1)
        .map((k) => g.radii[k]);
      const r = rs.length ? rs.reduce((s, v) => s + v, 0) / rs.length : g.maxR * 0.65;
      polyVis.effects.push({ type: 'coin', x: g.cx + r * Math.cos(a), y: g.cy + r * Math.sin(a), t0: ev.time });
      return;
    }
    if (ev.kind === 'meeting') {
      polyVis.coins++;
      polyCoinEl.textContent = coinLabel(polyVis.coins);
      polyVis.flashT = ev.time;
      const g = polyGeom();
      const k = ev.ks[0];
      const l = polyLayers[k];
      const p = l ? vertexPos(g, k, ev.beat % l.n, l.n) : { x: g.cx, y: g.cy - g.maxR };
      polyVis.effects.push({ type: 'coin', x: p.x, y: p.y, t0: ev.time });
      updateMeetCountdown();
    }
  }

  function renderPoly() {
    const now = ctx ? ctx.currentTime : 0;
    if (polyQueue.length) {
      // Прямой проход: при одинаковом timestamp порядок вставки сохраняется —
      // событие цикла/окна (сброс счётчика) обязано примениться раньше совпадения на старте.
      const due = [];
      const rest = [];
      for (const ev of polyQueue) (ev.time <= now ? due : rest).push(ev);
      polyQueue.length = 0;
      for (const ev of rest) polyQueue.push(ev);
      due.sort((a, b) => a.time - b.time);
      for (const ev of due) applyPolyEvent(ev, now);
    }
    drawPoly(now);
  }

  function drawPoly(now) {
    const c = polyCtx2d;
    const w = polySize.w;
    c.setTransform(polySize.dpr, 0, 0, polySize.dpr, 0, 0);
    c.clearRect(0, 0, w, w);
    const g = polyGeom();
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(139, 148, 167, 0.16)';
    c.beginPath();
    c.arc(g.cx, g.cy, g.ringR, 0, Math.PI * 2);
    c.stroke();
    if (running && polyVis) {
      let p = 0;
      if (polyModel === 'meter') {
        if (polyVis.lastBeat) {
          const beatsFloat = polyVis.lastBeat.idx + Math.max(0, now - polyVis.lastBeat.time) / (60 / bpm);
          p = (beatsFloat % Math.max(1, polyVis.windowBeats)) / Math.max(1, polyVis.windowBeats);
        }
      } else if (polyVis.cycleT > 0) {
        p = Math.min(1, Math.max(0, (now - polyVis.cycleStart) / polyVis.cycleT));
      }
      if (p > 0) {
        c.strokeStyle = 'rgba(56, 189, 248, 0.6)';
        c.beginPath();
        c.arc(g.cx, g.cy, g.ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
        c.stroke();
      }
    }
    if (polyVis && polyVis.flashT >= 0) {
      const age = now - polyVis.flashT;
      if (age >= 0 && age < 0.3) {
        c.strokeStyle = 'rgba(251, 191, 36, ' + ((1 - age / 0.3) * 0.6).toFixed(3) + ')';
        c.lineWidth = 4;
        c.beginPath();
        c.arc(g.cx, g.cy, g.ringR, 0, Math.PI * 2);
        c.stroke();
      }
    }
    if (polyLcmOn) {
      const m = polyLcm();
      if (m <= POLY_LCM_CAP) {
        // Точки решётки, на которые попадают акценты слоёв, — в цвет слоя и крупнее.
        const tint = new Map();
        if (polyModel === 'rhythm') {
          polyLayers.forEach((l, k) => {
            for (let j = 0; j < l.n; j++) {
              if (l.accents[j]) {
                const idx = Math.round((j * m) / l.n);
                if (!tint.has(idx)) tint.set(idx, POLY_COLORS[k % POLY_COLORS.length]);
              }
            }
          });
        } else {
          for (let b = 0; b < m; b++) {
            for (let k = 0; k < polyLayers.length; k++) {
              if (polyLayers[k].accents[b % polyLayers[k].n]) {
                tint.set(b, POLY_COLORS[k % POLY_COLORS.length]);
                break;
              }
            }
          }
        }
        for (let i = 0; i < m; i++) {
          const a = -Math.PI / 2 + (Math.PI * 2 * i) / m;
          const col = tint.get(i);
          c.fillStyle = col ? hexToRgba(col, 0.85) : 'rgba(139, 148, 167, 0.3)';
          c.beginPath();
          c.arc(g.cx + (g.ringR - 8) * Math.cos(a), g.cy + (g.ringR - 8) * Math.sin(a), col ? 2.5 : 1.5, 0, Math.PI * 2);
          c.fill();
        }
      }
    }
    polyLayers.forEach((l, k) => {
      const color = POLY_COLORS[k % POLY_COLORS.length];
      const n = l.n;
      c.lineWidth = 1.5;
      c.strokeStyle = hexToRgba(color, 0.22);
      c.beginPath();
      for (let j = 0; j < n; j++) {
        const p = vertexPos(g, k, j, n);
        if (j === 0) c.moveTo(p.x, p.y);
        else c.lineTo(p.x, p.y);
      }
      c.closePath();
      c.stroke();
      // Вершины по состоянию акцентов: сильный — залитый диск со свечением, обычный — тусклое кольцо.
      for (let j = 0; j < n; j++) {
        const p = vertexPos(g, k, j, n);
        if (l.accents[j]) {
          c.shadowColor = color;
          c.shadowBlur = 10;
          c.fillStyle = hexToRgba(color, 0.95);
          c.beginPath();
          c.arc(p.x, p.y, 5, 0, Math.PI * 2);
          c.fill();
          c.shadowBlur = 0;
        } else {
          c.lineWidth = 1.5;
          c.strokeStyle = hexToRgba(color, 0.4);
          c.beginPath();
          c.arc(p.x, p.y, 3, 0, Math.PI * 2);
          c.stroke();
        }
        if (j === 0) {
          c.lineWidth = 1.5;
          c.strokeStyle = hexToRgba(color, 0.5);
          c.beginPath();
          c.arc(p.x, p.y, 8, 0, Math.PI * 2);
          c.stroke();
        }
      }
      if (l.subdiv > 1) {
        c.fillStyle = hexToRgba(color, 0.28);
        for (let j = 0; j < n; j++) {
          for (let s = 1; s < l.subdiv; s++) {
            const p = subVertexPos(g, k, j, s, n, l.subdiv);
            c.beginPath();
            c.arc(p.x, p.y, 1.6, 0, Math.PI * 2);
            c.fill();
          }
        }
      }
      const m = polyVis ? polyVis.markers.get(l.id) : null;
      if (!m) return;
      const mn = m.n || n;
      let x;
      let y;
      if (polyModel === 'meter' && polyVis.lastBeat) {
        // Непрерывная орбита: 1 оборот за цикл слоя, клик при пересечении вершины.
        const tNow = running ? now : polyVis.frozenNow || now;
        const beatsFloat = polyVis.lastBeat.idx + Math.max(0, tNow - polyVis.lastBeat.time) / (60 / bpm);
        const a = -Math.PI / 2 + Math.PI * 2 * ((beatsFloat % mn) / mn);
        const r = g.radii[k] !== undefined ? g.radii[k] : g.maxR * 0.6;
        x = g.cx + r * Math.cos(a);
        y = g.cy + r * Math.sin(a);
      } else {
        const p = m.moveT < 0 ? 1 : Math.min(1, Math.max(0, (now - m.moveT) / POLY_MOVE_S));
        const e = 1 - Math.pow(1 - p, 3);
        const from = vertexPos(g, k, m.prevJ, mn);
        const to = vertexPos(g, k, m.curJ, mn);
        x = from.x + (to.x - from.x) * e;
        y = from.y + (to.y - from.y) * e;
      }
      // Текущая вершина подсвечена кольцом, как в панели.
      const cur = vertexPos(g, k, m.curJ, mn);
      c.lineWidth = 1.5;
      c.strokeStyle = hexToRgba(color, 0.55);
      c.beginPath();
      c.arc(cur.x, cur.y, 9, 0, Math.PI * 2);
      c.stroke();
      const boosted = now < m.accentUntil;
      const trailS = boosted ? POLY_TRAIL_ACCENT_S : POLY_TRAIL_S;
      if (running && polyTrailsOn) {
        m.trail.push({ x, y, t: now });
        if (m.trail.length > 90) m.trail.shift();
      }
      while (m.trail.length && now - m.trail[0].t > trailS) m.trail.shift();
      if (m.trail.length > 1) {
        c.lineWidth = boosted ? 3 : 2.5;
        c.lineCap = 'round';
        for (let i = 1; i < m.trail.length; i++) {
          const a = m.trail[i - 1];
          const b = m.trail[i];
          const alpha = (1 - (now - b.t) / trailS) * (boosted ? 0.75 : 0.45);
          if (alpha <= 0) continue;
          c.strokeStyle = hexToRgba(color, alpha);
          c.beginPath();
          c.moveTo(a.x, a.y);
          c.lineTo(b.x, b.y);
          c.stroke();
        }
      }
      c.shadowColor = color;
      c.shadowBlur = 12;
      c.fillStyle = color;
      c.beginPath();
      c.arc(x, y, m.curJ === 0 ? 7 : 5.5, 0, Math.PI * 2);
      c.fill();
      c.shadowBlur = 0;
    });
    if (polyHover && polyLayers[polyHover.k] && polyLayers[polyHover.k].id === polyHover.id) {
      c.lineWidth = 2;
      c.strokeStyle = hexToRgba(POLY_COLORS[polyHover.k % POLY_COLORS.length], 0.85);
      c.beginPath();
      c.arc(polyHover.x, polyHover.y, 11, 0, Math.PI * 2);
      c.stroke();
    }
    if (polyVis) {
      const fx = polyVis.effects;
      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i];
        const age = now - f.t0;
        if (f.type === 'pulse') {
          if (age < 0 || age >= f.dur) { fx.splice(i, 1); continue; }
          const p = age / f.dur;
          c.lineWidth = f.accent ? 3 : 2;
          c.strokeStyle = hexToRgba(f.color, (1 - p) * f.a0);
          c.beginPath();
          c.arc(f.x, f.y, f.r0 + (f.r1 - f.r0) * p, 0, Math.PI * 2);
          c.stroke();
          if (f.accent) {
            // Акцентный взрыв заметно крупнее и ярче: второе кольцо + вспышка в центре.
            c.lineWidth = 2;
            c.strokeStyle = hexToRgba(f.color, (1 - p) * f.a0 * 0.8);
            c.beginPath();
            c.arc(f.x, f.y, (f.r0 + (f.r1 - f.r0) * p) * 0.6, 0, Math.PI * 2);
            c.stroke();
            c.fillStyle = hexToRgba(f.color, (1 - p) * 0.5);
            c.beginPath();
            c.arc(f.x, f.y, 5 * (1 - p) + 1, 0, Math.PI * 2);
            c.fill();
          }
        } else if (f.type === 'ghost') {
          const dur = 0.22;
          if (age < 0 || age >= dur) { fx.splice(i, 1); continue; }
          const p = age / dur;
          c.lineWidth = 1.5;
          c.strokeStyle = hexToRgba(f.color, (1 - p) * 0.28);
          c.beginPath();
          c.arc(f.x, f.y, 4 + 10 * p, 0, Math.PI * 2);
          c.stroke();
        } else if (f.type === 'coin') {
          const dur = 0.5;
          if (age < 0 || age >= dur) { fx.splice(i, 1); continue; }
          const p = age / dur;
          c.lineWidth = 2.5;
          c.strokeStyle = 'rgba(230, 235, 242, ' + ((1 - p) * 0.9).toFixed(3) + ')';
          c.beginPath();
          c.arc(f.x, f.y, 6 + 40 * p, 0, Math.PI * 2);
          c.stroke();
          c.fillStyle = 'rgba(251, 191, 36, ' + ((1 - p) * 0.9).toFixed(3) + ')';
          for (let q = 0; q < 10; q++) {
            const a = (Math.PI * 2 * q) / 10 + f.t0;
            const d = 8 + 44 * p;
            c.beginPath();
            c.arc(f.x + d * Math.cos(a), f.y + d * Math.sin(a), 2 * (1 - p) + 0.5, 0, Math.PI * 2);
            c.fill();
          }
        }
      }
    }
  }

  modePolyBtn.addEventListener('click', () => {
    if (pcActive) {
      const sec = pcSelectedSection();
      if (sec && sec.mode !== 'poly') { sec.mode = 'poly'; if (!sec.polySnapshot) sec.polySnapshot = { model: 'rhythm', layers: [pcLayerSnap(4), pcLayerSnap(3)] }; pcLoadSectionToControls(sec); pcPersist(); pcRenderTable(); }
      return;
    }
    enterPoly();
  });
  modeNormalBtn.addEventListener('click', () => {
    if (pcActive) {
      const sec = pcSelectedSection();
      if (sec && sec.mode !== 'normal') { sec.mode = 'normal'; pcLoadSectionToControls(sec); pcPersist(); pcRenderTable(); }
      return;
    }
    exitPoly();
  });
  modelRhythmBtn.addEventListener('click', () => setPolyModel('rhythm'));
  modelMeterBtn.addEventListener('click', () => setPolyModel('meter'));
  polyAddBtn.addEventListener('click', addPolyLayer);
  polyResetBtn.addEventListener('click', resetPolyConfig);
  document.getElementById('polyPreset32').addEventListener('click', () => applyPolyPreset(3, 2));
  document.getElementById('polyPreset43').addEventListener('click', () => applyPolyPreset(4, 3));
  document.getElementById('polyPreset54').addEventListener('click', () => applyPolyPreset(5, 4));
  polyLcmToggle.addEventListener('change', () => {
    polyLcmOn = polyLcmToggle.checked;
    renderPolyMeta();
    persistPoly();
  });
  polyTrailsToggle.addEventListener('change', () => {
    polyTrailsOn = polyTrailsToggle.checked;
    if (!polyTrailsOn && polyVis) {
      for (const m of polyVis.markers.values()) m.trail.length = 0;
    }
    persistPoly();
  });
  window.addEventListener('resize', () => {
    if (polyMode) sizePolyCanvas();
  });
  polyCanvas.addEventListener('pointermove', onPolyPointerMove);
  polyCanvas.addEventListener('pointerleave', () => {
    polyHover = null;
    polyCanvas.style.cursor = '';
    polyTipEl.hidden = true;
  });
  polyCanvas.addEventListener('pointerup', onPolyPointerUp);

  // --- Кастомные сэмплы: киты (обычный клик + акцент) в IndexedDB ---

  function kitOf(id) {
    if (typeof id !== 'string' || id.indexOf('kit:') !== 0) return null;
    const kid = id.slice(4);
    return kits.find((k) => k.id === kid) || null;
  }

  function openIdb() {
    if (idbPromise) return idbPromise;
    idbPromise = new Promise((resolve) => {
      if (!window.indexedDB) { idbFailed = true; resolve(null); return; }
      let req;
      try { req = window.indexedDB.open(IDB_NAME, 1); } catch (err) { idbFailed = true; resolve(null); return; }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { idbFailed = true; resolve(null); };
      req.onblocked = () => { idbFailed = true; resolve(null); };
    });
    return idbPromise;
  }

  function idbTx(mode, fn) {
    return openIdb().then((db) => {
      if (!db) return false;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(IDB_STORE, mode);
          fn(tx.objectStore(IDB_STORE));
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
          tx.onabort = () => resolve(false);
        } catch (err) { resolve(false); }
      });
    });
  }

  function idbPut(rec) { return idbTx('readwrite', (s) => s.put(rec)); }
  function idbDelete(id) { return idbTx('readwrite', (s) => s.delete(id)); }

  function idbGetAll() {
    return openIdb().then((db) => {
      if (!db) return [];
      return new Promise((resolve) => {
        try {
          const req = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => resolve([]);
        } catch (err) { resolve([]); }
      });
    });
  }

  let decodeCtx = null;
  function getDecodeCtx() {
    // Offline-контекст: декод на старте не создаёт живой AudioContext без жеста.
    if (!decodeCtx) {
      const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      decodeCtx = new OAC(1, 1, 44100);
    }
    return decodeCtx;
  }

  async function processSampleBytes(bytes) {
    const ac = getDecodeCtx();
    const decoded = await ac.decodeAudioData(bytes.slice(0));
    const sr = decoded.sampleRate;
    const len = Math.min(decoded.length, Math.floor(SAMPLE_MAX_S * sr));
    if (len < 1) throw new Error('empty');
    const out = ac.createBuffer(decoded.numberOfChannels, len, sr);
    let peak = 0;
    for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
      const src = decoded.getChannelData(ch);
      const dst = out.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        dst[i] = src[i];
        const a = Math.abs(src[i]);
        if (a > peak) peak = a;
      }
    }
    const scale = peak > 0 ? SAMPLE_PEAK / peak : 1;
    const fade = Math.min(Math.floor(SAMPLE_FADE_S * sr), len);
    for (let ch = 0; ch < out.numberOfChannels; ch++) {
      const d = out.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] *= scale;
      for (let i = 0; i < fade; i++) d[len - 1 - i] *= i / fade;
    }
    return out;
  }

  function bufferPeaks(buf, buckets) {
    const data = buf.getChannelData(0);
    const out = [];
    const step = Math.max(1, Math.floor(data.length / buckets));
    for (let i = 0; i < buckets; i++) {
      let max = 0;
      const end = Math.min(data.length, (i + 1) * step);
      for (let j = i * step; j < end; j++) {
        const a = Math.abs(data[j]);
        if (a > max) max = a;
      }
      out.push(max);
    }
    return out;
  }

  function fmtSize(n) {
    return n >= 1024 * 1024 ? (n / 1024 / 1024).toFixed(1) + ' МБ' : Math.max(1, Math.round(n / 1024)) + ' КБ';
  }

  function previewKit(kit) {
    if (muted || !kit.buffer) return;
    ensureAudio();
    playKit(kit, 'accent', ctx.currentTime + 0.01, {});
  }

  function openSamplePicker(target) {
    sampleTarget = target || null;
    sampleFileInput.value = '';
    sampleFileInput.click();
  }

  async function handleSampleFile(file, target) {
    if (!file) return;
    if (file.size > SAMPLE_MAX_BYTES) {
      showToast('Файл больше 5 МБ — выберите короче', null);
      return;
    }
    if (!/^audio\//.test(file.type) && !/\.(wav|mp3|ogg|m4a|flac)$/i.test(file.name)) {
      showToast('Нужен аудиофайл (wav, mp3, ogg, m4a, flac)', null);
      return;
    }
    if ((!target || !target.kitId) && kits.length >= KIT_MAX) {
      showToast('Лимит ' + KIT_MAX + ' китов', null);
      return;
    }
    let bytes;
    try { bytes = await file.arrayBuffer(); } catch (err) { showToast('Не удалось прочитать файл', null); return; }
    let buf;
    try { buf = await processSampleBytes(bytes); } catch (err) { showToast('Битый формат — не удалось декодировать аудио', null); return; }
    if (target && target.kitId) {
      const kit = kits.find((k) => k.id === target.kitId);
      if (!kit) return;
      kit.accentBuffer = buf;
      kit.accentBytes = bytes;
      kit.accentPeaks = bufferPeaks(buf, 48);
      idbPut({ id: kit.id, name: kit.name, bytes: kit.bytes, accentBytes: bytes, createdAt: kit.createdAt });
      buildSampleRows();
      showToast('Акцент-слот: ' + file.name, null);
      previewKit(kit);
      return;
    }
    const kit = {
      id: 'k' + (++kitIdSeq) + '-' + Date.now().toString(36),
      name: file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Сэмпл',
      buffer: buf,
      accentBuffer: null,
      bytes,
      accentBytes: null,
      createdAt: Date.now(),
      peaks: bufferPeaks(buf, 48),
      accentPeaks: null,
    };
    kits.push(kit);
    const saved = await idbPut({ id: kit.id, name: kit.name, bytes, accentBytes: null, createdAt: kit.createdAt });
    if (!saved) idbFailed = true;
    if (idbFailed) showToast('IndexedDB недоступен — сэмплы живут до перезагрузки', null);
    buildSampleRows();
    refreshVoiceSelects();
    if (target && target.layer) {
      target.layer.voice = 'kit:' + kit.id;
      buildPolyRows();
      persistPoly();
    } else if (target && target.voice === 'normal') {
      setVoice('kit:' + kit.id, false);
    } else if (target && target.pcSec) {
      target.pcSec.voice = 'kit:' + kit.id;
      if (target.pcSec.id === pcSelectedId) { voice = target.pcSec.voice; updateVoiceUI(); }
      pcPersist();
      pcRenderTable();
    }
    previewKit(kit);
    if (debug) console.log('[sample] loaded', kit.name, buf.duration.toFixed(3), 's');
  }

  function kitRecord(kit) {
    return { id: kit.id, name: kit.name, bytes: kit.bytes, accentBytes: kit.accentBytes, createdAt: kit.createdAt };
  }

  function deleteKit(id) {
    const i = kits.findIndex((k) => k.id === id);
    if (i === -1) return;
    const kit = kits[i];
    const vid = 'kit:' + id;
    const layerIds = polyLayers.filter((l) => l.voice === vid).map((l) => l.id);
    const hadNormal = voice === vid;
    kits.splice(i, 1);
    for (const l of polyLayers) {
      if (l.voice === vid) l.voice = 'click';
    }
    if (hadNormal) { voice = 'click'; updateVoiceUI(); persistSound(); }
    if (layerIds.length) { buildPolyRows(); persistPoly(); }
    idbDelete(id);
    buildSampleRows();
    refreshVoiceSelects();
    showToast('Кит «' + kit.name + '» удалён' + (layerIds.length ? ' — слои на «Клик»' : ''), () => {
      kits.push(kit);
      idbPut(kitRecord(kit));
      for (const l of polyLayers) {
        if (layerIds.includes(l.id)) l.voice = vid;
      }
      if (hadNormal) { voice = vid; updateVoiceUI(); persistSound(); }
      buildPolyRows();
      persistPoly();
      buildSampleRows();
      refreshVoiceSelects();
    });
  }

  function clearKits() {
    if (!kits.length) return;
    const snapshot = kits.slice();
    const assignments = polyLayers.map((l) => ({ id: l.id, voice: l.voice }));
    const normalVoice = voice;
    kits = [];
    for (const l of polyLayers) {
      if (kitOf(l.voice)) l.voice = 'click';
    }
    if (kitOf(voice)) { voice = 'click'; updateVoiceUI(); persistSound(); }
    for (const kit of snapshot) idbDelete(kit.id);
    buildPolyRows();
    persistPoly();
    buildSampleRows();
    refreshVoiceSelects();
    showToast('Все киты удалены', () => {
      kits = snapshot;
      for (const kit of snapshot) idbPut(kitRecord(kit));
      for (const a of assignments) {
        const l = polyLayers.find((x) => x.id === a.id);
        if (l && kitOf(a.voice)) l.voice = a.voice;
      }
      if (kitOf(normalVoice)) { voice = normalVoice; updateVoiceUI(); persistSound(); }
      buildPolyRows();
      persistPoly();
      buildSampleRows();
      refreshVoiceSelects();
    });
  }

  function drawWave(cv, kit) {
    const c = cv.getContext('2d');
    const w = cv.width;
    const h = cv.height;
    c.clearRect(0, 0, w, h);
    const peaks = kit.peaks || [];
    const bw = w / Math.max(1, peaks.length);
    c.fillStyle = '#fbbf24';
    for (let i = 0; i < peaks.length; i++) {
      const bh = Math.max(1, peaks[i] * (h - 2));
      c.fillRect(i * bw, (h - bh) / 2, Math.max(1, bw - 0.5), bh);
    }
    if (kit.accentPeaks) {
      const ap = kit.accentPeaks;
      const abw = w / ap.length;
      c.fillStyle = 'rgba(34, 211, 238, 0.85)';
      for (let i = 0; i < ap.length; i++) {
        const bh = Math.max(1, ap[i] * (h / 2 - 1));
        c.fillRect(i * abw, h / 2 - bh / 2, Math.max(1, abw - 0.5), bh);
      }
    }
  }

  function buildSampleRows() {
    sampleListEl.textContent = '';
    sampleClearBtn.disabled = kits.length === 0;
    for (const kit of kits) {
      const row = document.createElement('div');
      row.className = 'sample-row';
      row.innerHTML =
        '<canvas class="sample-wave" width="96" height="28" aria-hidden="true"></canvas>' +
        '<div class="sample-info">' +
          '<span class="sample-name" title="Клик — переименовать">' + escapeHtml(kit.name) + '</span>' +
          '<span class="sample-meta">' + kit.buffer.duration.toFixed(2) + ' с · ' + fmtSize(kit.bytes.byteLength) +
            (kit.accentBuffer ? ' · акцент ' + fmtSize(kit.accentBytes.byteLength) : ' · акцент —') + '</span>' +
        '</div>' +
        '<button type="button" class="btn-small sample-preview" title="Превью" aria-label="Превью кита ' + escapeHtml(kit.name) + '">▶</button>' +
        '<button type="button" class="btn-small sample-accent" title="Загрузить акцент-слот">Акцент…</button>' +
        '<button type="button" class="btn-small sample-del" title="Удалить кит" aria-label="Удалить кит ' + escapeHtml(kit.name) + '">✕</button>';
      drawWave(row.querySelector('.sample-wave'), kit);
      const nameEl = row.querySelector('.sample-name');
      nameEl.addEventListener('click', () => {
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'sample-rename';
        input.value = kit.name;
        input.maxLength = 40;
        input.setAttribute('aria-label', 'Имя кита');
        nameEl.replaceWith(input);
        input.focus();
        input.select();
        input.addEventListener('blur', () => {
          kit.name = input.value.trim() || kit.name;
          idbPut(kitRecord(kit));
          buildSampleRows();
          refreshVoiceSelects();
        });
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') input.blur();
          if (e.key === 'Escape') { input.value = kit.name; input.blur(); }
        });
      });
      row.querySelector('.sample-preview').addEventListener('click', () => previewKit(kit));
      row.querySelector('.sample-accent').addEventListener('click', () => openSamplePicker({ kitId: kit.id }));
      row.querySelector('.sample-del').addEventListener('click', () => deleteKit(kit.id));
      sampleListEl.appendChild(row);
    }
  }

  function refreshVoiceSelects() {
    voiceCustomSelect.innerHTML = '<option value="">— синт —</option>' +
      kits.map((kit) => '<option value="kit:' + kit.id + '">' + escapeHtml(kit.name) + '</option>').join('') +
      '<option value="__load">+ Загрузить…</option>';
    voiceCustomSelect.value = kitOf(voice) ? voice : '';
    Array.from(polyLayersEl.children).forEach((row, k) => {
      const sel = row.querySelector('.poly-voice');
      const l = polyLayers[k];
      if (sel && l) sel.innerHTML = voiceOptionsHtml(l.voice);
    });
    if (pcActive && pcArr) {
      for (const sec of pcArr.sections) {
        if (sec.voice.indexOf('kit:') === 0 && !kitOf(sec.voice)) sec.voice = 'click';
        if (sec.polySnapshot) for (const l of sec.polySnapshot.layers) if (l.voice.indexOf('kit:') === 0 && !kitOf(l.voice)) l.voice = 'click';
      }
      pcRenderTable();
    }
  }

  async function loadKits() {
    const recs = await idbGetAll();
    for (const rec of recs) {
      if (kits.length >= KIT_MAX) break;
      try {
        const buf = await processSampleBytes(rec.bytes);
        const kit = {
          id: rec.id,
          name: rec.name || 'Сэмпл',
          buffer: buf,
          accentBuffer: null,
          bytes: rec.bytes,
          accentBytes: rec.accentBytes || null,
          createdAt: rec.createdAt || Date.now(),
          peaks: bufferPeaks(buf, 48),
          accentPeaks: null,
        };
        if (rec.accentBytes) {
          try {
            kit.accentBuffer = await processSampleBytes(rec.accentBytes);
            kit.accentPeaks = bufferPeaks(kit.accentBuffer, 48);
          } catch (err) { kit.accentBytes = null; }
        }
        kits.push(kit);
      } catch (err) { /* битая запись — пропускаем */ }
    }
    let changed = false;
    for (const l of polyLayers) {
      if (l.voice.indexOf('kit:') === 0 && !kitOf(l.voice)) { l.voice = 'click'; changed = true; }
    }
    if (voice.indexOf('kit:') === 0 && !kitOf(voice)) { voice = 'click'; updateVoiceUI(); persistSound(); changed = true; }
    buildSampleRows();
    refreshVoiceSelects();
    if (changed) { buildPolyRows(); persistPoly(); }
    if (polyMode) renderPolyMeta();
  }

  sampleDropEl.addEventListener('dragover', (e) => {
    e.preventDefault();
    sampleDropEl.classList.add('drop-hint');
  });
  sampleDropEl.addEventListener('dragleave', () => sampleDropEl.classList.remove('drop-hint'));
  sampleDropEl.addEventListener('drop', (e) => {
    e.preventDefault();
    sampleDropEl.classList.remove('drop-hint');
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) handleSampleFile(f, null);
  });
  sampleDropEl.addEventListener('click', () => openSamplePicker(null));
  sampleFileInput.addEventListener('change', () => {
    const f = sampleFileInput.files && sampleFileInput.files[0];
    const target = sampleTarget;
    sampleTarget = null;
    sampleFileInput.value = '';
    if (f) handleSampleFile(f, target);
  });
  sampleClearBtn.addEventListener('click', clearKits);
  voiceCustomSelect.addEventListener('change', () => {
    if (voiceCustomSelect.value === '__load') {
      voiceCustomSelect.value = kitOf(voice) ? voice : '';
      openSamplePicker({ voice: 'normal' });
      return;
    }
    setVoice(voiceCustomSelect.value === '' ? 'click' : voiceCustomSelect.value, true);
  });

  // --- Конструктор паттернов: аранжировка из секций, играется по цепочке ---

  const Logic = window.Logic;
  const Entitlements = window.Entitlements;
  const LS_PC = 'metronome.pattern';
  const pcTeaserEl = document.getElementById('pcTeaser');
  const pcPanelEl = document.getElementById('pcPanel');
  const pcTableEl = document.getElementById('pcTable');
  const pcToggleFree = document.getElementById('pcFree');
  const pcToggleCtor = document.getElementById('pcCtor');
  const pcAddBtn = document.getElementById('pcAdd');
  const pcSnapBtn = document.getElementById('pcSnap');
  const pcLoopSelect = document.getElementById('pcLoop');
  const pcNameField = document.getElementById('pcName');
  const pcTotalEl = document.getElementById('pcTotal');
  const pcExportBtn = document.getElementById('pcExport');
  const pcImportBtn = document.getElementById('pcImport');
  const pcImportFile = document.getElementById('pcImportFile');
  const pcSeedWarmup = document.getElementById('pcSeedWarmup');
  const pcSeedPoly = document.getElementById('pcSeedPoly');
  const pcSeedIntervals = document.getElementById('pcSeedIntervals');

  let pcActive = false;
  let pcArr = null;
  let pcSelectedId = null;
  let pcIdSeq = 0;
  let pcSecIdx = 0;
  let pcBarIdx = 0;
  let pcBeatIdx = 0;
  let pcNextTime = 0;
  let pcBarBpm = 120;
  let pcBarMeter = 4;
  let pcFreeStash = null;

  function pcGenId() {
    return 's' + (++pcIdSeq) + '-' + Date.now().toString(36);
  }

  function pcMakeSection(partial) {
    const sec = Logic.normalizeSection(partial, beatsPerMeasure);
    sec.id = (partial && partial.id) || pcGenId();
    if (sec.mode === 'poly' && !sec.polySnapshot) {
      sec.polySnapshot = { model: 'rhythm', layers: [pcLayerSnap(4), pcLayerSnap(3)] };
    }
    return sec;
  }

  function pcLayerSnap(n, opts) {
    const o = opts || {};
    return {
      n, voice: o.voice || 'click', gain: o.gain === undefined ? 80 : o.gain,
      mute: Boolean(o.mute), solo: Boolean(o.solo), subdiv: o.subdiv || 1,
      filter: o.filter || 'all',
      accents: Array.isArray(o.accents) ? o.accents.slice() : Array.from({ length: n }, (_, i) => i === 0),
    };
  }

  function pcSnapshotLayers() {
    return {
      model: polyModel,
      layers: polyLayers.map((l) => pcLayerSnap(l.pendingN === null ? l.n : l.pendingN, l)),
    };
  }

  function pcSelectedSection() {
    return pcArr ? pcArr.sections.find((s) => s.id === pcSelectedId) || null : null;
  }

  function pcSeeds() {
    return {
      warmup: {
        name: 'Разминка 90→120', loop: 'chain',
        sections: [pcMakeSection({ name: 'Разминка', bars: 8, meter: 4, bpmFrom: 90, bpmTo: 120, subdiv: 1, mode: 'normal' })],
      },
      poly: {
        name: 'Поли-сет 4:3 / 7:8', loop: 'chain',
        sections: [
          pcMakeSection({ name: '4:3', bars: 4, meter: 4, bpmFrom: 120, bpmTo: 120, mode: 'poly', polySnapshot: { model: 'rhythm', layers: [pcLayerSnap(4), pcLayerSnap(3)] } }),
          pcMakeSection({ name: '7:8', bars: 4, meter: 7, bpmFrom: 120, bpmTo: 120, mode: 'poly', polySnapshot: { model: 'rhythm', layers: [pcLayerSnap(7), pcLayerSnap(8)] } }),
        ],
      },
      intervals: {
        name: 'Интервалы 4×4', loop: 'chain',
        sections: [1, 2, 3, 4].map((s, i) => pcMakeSection({ name: 'Сет ' + s, bars: 4, meter: 4, bpmFrom: 120, bpmTo: 120, subdiv: s, mode: 'normal', accents: Logic.accentsFromPreset('first', 4) })),
      },
    };
  }

  function pcDefaultArr() {
    return pcSeeds().warmup;
  }

  function pcLoad() {
    let arr = null;
    try {
      const raw = JSON.parse(localStorage.getItem(LS_PC) || 'null');
      if (raw) {
        const v = Logic.validateArrangement(raw);
        if (v.ok) arr = v.value;
      }
    } catch (err) { /* останутся дефолты */ }
    pcArr = arr || pcDefaultArr();
    pcSelectedId = pcArr.sections.length ? pcArr.sections[0].id : null;
    pcLoopSelect.value = pcArr.loop;
    pcNameField.value = pcArr.name;
  }

  function pcPersist() {
    if (!pcArr) return;
    lsSet(LS_PC, JSON.stringify(pcArr));
  }

  function fmtDur(s) {
    const m = Math.floor(s / 60);
    const sec = Math.round(s % 60);
    return m + ':' + String(sec).padStart(2, '0');
  }

  function pcRenderTable() {
    if (!pcArr) return;
    pcTableEl.textContent = '';
    const head = document.createElement('div');
    head.className = 'pc-row pc-head';
    head.innerHTML =
      '<span class="pc-c-num">#</span><span class="pc-c-name">Имя</span><span class="pc-c-bars">Такты</span>' +
      '<span class="pc-c-meter">Размер</span><span class="pc-c-bpm">BPM от→до</span><span class="pc-c-sub">Деление</span>' +
      '<span class="pc-c-acc">Акценты</span><span class="pc-c-voice">Кит</span><span class="pc-c-mode">Режим</span>' +
      '<span class="pc-c-act">Действия</span>';
    pcTableEl.appendChild(head);
    pcArr.sections.forEach((sec, idx) => {
      const row = document.createElement('div');
      row.className = 'pc-row' + (sec.id === pcSelectedId ? ' selected' : '');
      row.dataset.id = sec.id;
      row.draggable = true;
      const dur = Logic.sectionDuration(sec);
      row.title = sec.name + ' · ' + fmtDur(dur);
      row.innerHTML =
        '<span class="pc-c-num pc-handle" title="Перетащить">' + (idx + 1) + '</span>' +
        '<span class="pc-c-name"><input type="text" class="pc-name" maxlength="40" value="' + escapeHtml(sec.name) + '" title="' + escapeHtml(sec.name) + '" aria-label="Имя секции"></span>' +
        '<span class="pc-c-bars"><span class="pc-stepper"><button type="button" class="pc-step" data-d="-1">−</button><b class="pc-bars">' + sec.bars + '</b><button type="button" class="pc-step" data-d="1">+</button></span></span>' +
        '<span class="pc-c-meter"><select class="pc-meter">' + Logic.METERS.map((m) => '<option value="' + m + '"' + (m === sec.meter ? ' selected' : '') + '>' + m + '/4</option>').join('') + '</select></span>' +
        '<span class="pc-c-bpm"><input type="number" class="pc-bpm-from" min="30" max="240" value="' + sec.bpmFrom + '" aria-label="BPM от"><i>→</i><input type="number" class="pc-bpm-to" min="30" max="240" value="' + sec.bpmTo + '" aria-label="BPM до"></span>' +
        '<span class="pc-c-sub"><select class="pc-sub">' + [1, 2, 3, 4].map((s) => '<option value="' + s + '"' + (s === sec.subdiv ? ' selected' : '') + '>×' + s + '</option>').join('') + '</select></span>' +
        '<span class="pc-c-acc"><span class="pc-acc"></span></span>' +
        '<span class="pc-c-voice"><select class="pc-voice">' + voiceOptionsHtml(sec.voice) + '</select></span>' +
        '<span class="pc-c-mode"><button type="button" class="pc-mode-chip" aria-pressed="' + (sec.mode === 'poly') + '" title="Режим секции">' + (sec.mode === 'poly' ? 'Поли' : 'Обычный') + '</button></span>' +
        '<span class="pc-c-act">' +
          '<button type="button" class="pc-act pc-dup" title="Дублировать" aria-label="Дублировать секцию">⧉</button>' +
          '<button type="button" class="pc-act pc-up" title="Вверх" aria-label="Переместить вверх">↑</button>' +
          '<button type="button" class="pc-act pc-down" title="Вниз" aria-label="Переместить вниз">↓</button>' +
          '<button type="button" class="pc-act pc-del" title="Удалить" aria-label="Удалить секцию">✕</button>' +
        '</span>' +
        '<span class="pc-progress"><span class="pc-progress-fill"></span><span class="pc-progress-text"></span></span>';
      const accBox = row.querySelector('.pc-acc');
      const ACC_CAP = 8;
      sec.accents.slice(0, ACC_CAP).forEach((a, j) => {
        const d = document.createElement('button');
        d.type = 'button';
        d.className = 'pc-acc-dot' + (a ? ' accent' : '');
        d.setAttribute('aria-label', 'Акцент доли ' + (j + 1));
        d.addEventListener('click', (e) => {
          e.stopPropagation();
          sec.accents[j] = !sec.accents[j];
          if (sec.id === pcSelectedId) { accents = sec.accents.slice(); accentPreset.value = Logic.accentPresetOf(accents); syncDots(); }
          pcPersist(); pcRenderTable();
        });
        accBox.appendChild(d);
      });
      if (sec.accents.length > ACC_CAP) {
        const chip = document.createElement('span');
        chip.className = 'pc-acc-more';
        chip.textContent = '+' + (sec.accents.length - ACC_CAP);
        chip.title = 'Ещё ' + (sec.accents.length - ACC_CAP) + ' долей';
        accBox.appendChild(chip);
      }
      row.addEventListener('click', () => pcSelectSection(sec.id, running));
      row.querySelector('.pc-name').addEventListener('click', (e) => e.stopPropagation());
      row.querySelector('.pc-name').addEventListener('change', (e) => {
        sec.name = e.target.value.trim() || sec.name;
        pcPersist(); pcRenderTable();
      });
      row.querySelectorAll('.pc-step').forEach((b) => b.addEventListener('click', (e) => {
        e.stopPropagation();
        sec.bars = Math.round(Logic.clampNum(sec.bars + Number(b.dataset.d), 1, 64, sec.bars));
        pcPersist(); pcRenderTable();
      }));
      row.querySelector('.pc-meter').addEventListener('change', (e) => {
        e.stopPropagation();
        sec.meter = Number(e.target.value);
        sec.accents = Array.from({ length: sec.meter }, (_, i) => Boolean(sec.accents[i]));
        if (sec.id === pcSelectedId) pcLoadSectionToControls(sec);
        pcPersist(); pcRenderTable();
      });
      const bf = row.querySelector('.pc-bpm-from');
      const bt = row.querySelector('.pc-bpm-to');
      bf.addEventListener('change', (e) => {
        e.stopPropagation();
        sec.bpmFrom = Math.round(Logic.clampNum(e.target.value, 30, 240, sec.bpmFrom));
        if (sec.bpmTo < sec.bpmFrom) sec.bpmTo = sec.bpmFrom;
        if (sec.id === pcSelectedId) { bpm = sec.bpmFrom; applyBpm(bpm, true); }
        pcPersist(); pcRenderTable();
      });
      bt.addEventListener('change', (e) => {
        e.stopPropagation();
        sec.bpmTo = Math.round(Logic.clampNum(e.target.value, 30, 240, sec.bpmTo));
        pcPersist(); pcRenderTable();
      });
      row.querySelector('.pc-sub').addEventListener('change', (e) => {
        e.stopPropagation();
        sec.subdiv = Math.round(Logic.clampNum(e.target.value, 1, 4, sec.subdiv));
        if (sec.id === pcSelectedId) { subdiv = sec.subdiv; subdivSelect.value = String(subdiv); buildBeats(); }
        pcPersist(); pcRenderTable();
      });
      row.querySelector('.pc-voice').addEventListener('change', (e) => {
        e.stopPropagation();
        if (e.target.value === '__load') { e.target.value = sec.voice; openSamplePicker({ pcSec: sec }); return; }
        sec.voice = VOICES[e.target.value] || kitOf(e.target.value) ? e.target.value : 'click';
        if (sec.id === pcSelectedId) { voice = sec.voice; updateVoiceUI(); }
        pcPersist(); pcRenderTable();
      });
      row.querySelector('.pc-mode-chip').addEventListener('click', (e) => {
        e.stopPropagation();
        sec.mode = sec.mode === 'poly' ? 'normal' : 'poly';
        if (sec.mode === 'poly' && !sec.polySnapshot) sec.polySnapshot = { model: 'rhythm', layers: [pcLayerSnap(4), pcLayerSnap(3)] };
        if (sec.id === pcSelectedId) pcLoadSectionToControls(sec);
        pcPersist(); pcRenderTable();
      });
      row.querySelector('.pc-dup').addEventListener('click', (e) => { e.stopPropagation(); pcDuplicate(sec.id); });
      row.querySelector('.pc-up').addEventListener('click', (e) => { e.stopPropagation(); pcMove(sec.id, -1); });
      row.querySelector('.pc-down').addEventListener('click', (e) => { e.stopPropagation(); pcMove(sec.id, 1); });
      row.querySelector('.pc-del').addEventListener('click', (e) => { e.stopPropagation(); pcDelete(sec.id); });
      row.addEventListener('dragstart', (e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', sec.id);
        row.classList.add('dragging');
      });
      row.addEventListener('dragend', () => row.classList.remove('dragging'));
      row.addEventListener('dragover', (e) => { e.preventDefault(); row.classList.add('drop-hint'); });
      row.addEventListener('dragleave', () => row.classList.remove('drop-hint'));
      row.addEventListener('drop', (e) => {
        e.preventDefault();
        row.classList.remove('drop-hint');
        const fromId = e.dataTransfer.getData('text/plain');
        if (fromId && fromId !== sec.id) pcReorder(fromId, sec.id);
      });
      pcTableEl.appendChild(row);
    });
    pcTotalEl.textContent = 'Итого: ' + fmtDur(Logic.arrangementDuration(pcArr.sections)) + ' · ' + pcArr.sections.length + ' секц.';
    pcUpdatePlayhead();
  }

  function pcUpdatePlayhead() {
    if (!pcArr) return;
    const playingId = running && pcActive && pcArr.sections[pcSecIdx] ? pcArr.sections[pcSecIdx].id : null;
    Array.from(pcTableEl.children).forEach((row) => {
      if (!row.dataset.id) return;
      const isPlay = row.dataset.id === playingId;
      row.classList.toggle('playing', isPlay);
      const fill = row.querySelector('.pc-progress-fill');
      const text = row.querySelector('.pc-progress-text');
      if (isPlay) {
        const sec = pcArr.sections[pcSecIdx];
        const pct = Math.min(100, ((pcBarIdx + (polyMode ? 0 : pcBeatIdx / Math.max(1, pcBarMeter))) / Math.max(1, sec.bars)) * 100);
        if (fill) fill.style.width = pct + '%';
        if (text) text.textContent = 'такт ' + Math.min(sec.bars, pcBarIdx + 1) + ' из ' + sec.bars;
      } else {
        if (fill) fill.style.width = '0%';
        if (text) text.textContent = '';
      }
    });
  }

  function pcSelectSection(id, jump) {
    const idx = pcArr.sections.findIndex((s) => s.id === id);
    if (idx === -1) return;
    pcSelectedId = id;
    const sec = pcArr.sections[idx];
    pcLoadSectionToControls(sec);
    if (jump && running) pcJumpTo(idx);
    pcRenderTable();
  }

  function pcLoadSectionToControls(sec) {
    pcSelectedId = sec.id;
    beatsPerMeasure = sec.meter;
    meterSelect.value = String(sec.meter);
    accents = sec.accents.slice();
    accentPreset.value = Logic.accentPresetOf(accents);
    subdiv = sec.subdiv;
    subdivSelect.value = String(subdiv);
    voice = sec.voice;
    updateVoiceUI();
    bpm = sec.bpmFrom;
    slider.value = String(bpm);
    numberField.value = String(bpm);
    bpmDisplay.textContent = String(bpm);
    updateGroupings();
    pcApplyScene(sec);
  }

  function pcApplyScene(sec) {
    const isPoly = sec.mode === 'poly';
    polyMode = isPoly;
    document.body.classList.toggle('poly-on', isPoly);
    modeNormalBtn.setAttribute('aria-pressed', String(!isPoly));
    modePolyBtn.setAttribute('aria-pressed', String(isPoly));
    polySceneEl.hidden = !isPoly;
    polyPanelEl.hidden = !isPoly;
    if (isPoly) {
      const snap = sec.polySnapshot || { model: 'rhythm', layers: [pcLayerSnap(4), pcLayerSnap(3)] };
      polyModel = snap.model === 'meter' ? 'meter' : 'rhythm';
      polyLayers = (snap.layers || []).map((l) => makePolyLayer(l.n, l));
      if (!polyLayers.length) polyLayers = defaultPolyLayers();
      modelRhythmBtn.setAttribute('aria-pressed', String(polyModel === 'rhythm'));
      modelMeterBtn.setAttribute('aria-pressed', String(polyModel === 'meter'));
      buildPolyRows();
      renderPolyMeta();
      resetPolyVis();
      sizePolyCanvas();
      startPolyLoop();
    } else {
      stopPolyLoop();
      for (const l of polyLayers) if (l.gainNode) { l.gainNode.disconnect(); l.gainNode = null; }
      polyQueue.length = 0;
      polyScheduled.length = 0;
      buildBeats();
    }
  }

  // Оптимистичная запись живых контролов в выбранную секцию.
  function pcSyncSelected() {
    if (!pcActive) return;
    const sec = pcSelectedSection();
    if (!sec) return;
    if (sec.mode === 'poly') {
      sec.polySnapshot = pcSnapshotLayers();
    } else {
      sec.meter = beatsPerMeasure;
      sec.accents = accents.slice();
      sec.subdiv = subdiv;
      sec.voice = voice;
      const wasConst = sec.bpmFrom === sec.bpmTo;
      sec.bpmFrom = bpm;
      if (wasConst) sec.bpmTo = bpm;
    }
    pcPersist();
    pcRenderTable();
  }

  function pcSyncPolySnapshot() {
    const sec = pcSelectedSection();
    if (sec && sec.mode === 'poly') { sec.polySnapshot = pcSnapshotLayers(); pcPersist(); pcRenderTable(); }
  }

  function pcAddSection() {
    const sec = pcMakeSection({ name: 'Секция ' + (pcArr.sections.length + 1), bars: 4, meter: beatsPerMeasure, bpmFrom: bpm, bpmTo: bpm, subdiv, mode: polyMode ? 'poly' : 'normal', accents: accents.slice(), voice, polySnapshot: polyMode ? pcSnapshotLayers() : null });
    pcArr.sections.push(sec);
    pcSelectedId = sec.id;
    pcPersist(); pcRenderTable();
  }

  function pcDuplicate(id) {
    const idx = pcArr.sections.findIndex((s) => s.id === id);
    if (idx === -1) return;
    const copy = JSON.parse(JSON.stringify(pcArr.sections[idx]));
    copy.id = pcGenId();
    copy.name = (copy.name + ' (копия)').slice(0, 40);
    pcArr.sections.splice(idx + 1, 0, copy);
    pcPersist(); pcRenderTable();
  }

  function pcMove(id, dir) {
    const idx = pcArr.sections.findIndex((s) => s.id === id);
    const j = idx + dir;
    if (idx === -1 || j < 0 || j >= pcArr.sections.length) return;
    const [s] = pcArr.sections.splice(idx, 1);
    pcArr.sections.splice(j, 0, s);
    pcPersist(); pcRenderTable();
  }

  function pcReorder(fromId, toId) {
    const from = pcArr.sections.findIndex((s) => s.id === fromId);
    const to = pcArr.sections.findIndex((s) => s.id === toId);
    if (from === -1 || to === -1) return;
    const [s] = pcArr.sections.splice(from, 1);
    pcArr.sections.splice(to, 0, s);
    pcPersist(); pcRenderTable();
  }

  function pcDelete(id) {
    const idx = pcArr.sections.findIndex((s) => s.id === id);
    if (idx === -1) return;
    const [removed] = pcArr.sections.splice(idx, 1);
    if (pcSelectedId === id) pcSelectedId = pcArr.sections.length ? pcArr.sections[Math.min(idx, pcArr.sections.length - 1)].id : null;
    if (running && pcSecIdx === idx) { stop(); }
    else if (running && pcSecIdx > idx) pcSecIdx--;
    pcPersist(); pcRenderTable();
    showToast('Секция «' + removed.name + '» удалена', () => {
      pcArr.sections.splice(Math.min(idx, pcArr.sections.length), 0, removed);
      pcPersist(); pcRenderTable();
    });
  }

  function pcApplySeed(key) {
    if (running) stop();
    pcArr = pcSeeds()[key];
    pcSelectedId = pcArr.sections[0].id;
    pcLoopSelect.value = pcArr.loop;
    pcNameField.value = pcArr.name;
    pcLoadSectionToControls(pcArr.sections[0]);
    pcPersist(); pcRenderTable();
    showToast('Пресет загружен', null);
  }

  function pcExport() {
    const blob = new Blob([JSON.stringify(pcArr, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = (pcArr.name || 'arrangement') + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function pcImport(file) {
    if (!file) return;
    let raw;
    try { raw = JSON.parse(await file.text()); } catch (err) { showToast('Битый JSON-файл', null); return; }
    const v = Logic.validateArrangement(raw);
    if (!v.ok) { showToast('Импорт отклонён: ' + v.error, null); return; }
    if (running) stop();
    pcArr = v.value;
    pcArr.sections.forEach((s) => { if (s.mode === 'poly' && s.polySnapshot) s.polySnapshot.layers.forEach((l) => { if (!kitOf(l.voice) && !VOICES[l.voice]) l.voice = 'click'; }); if (!kitOf(s.voice) && !VOICES[s.voice]) s.voice = 'click'; });
    pcSelectedId = pcArr.sections.length ? pcArr.sections[0].id : null;
    pcLoopSelect.value = pcArr.loop;
    pcNameField.value = pcArr.name;
    if (pcArr.sections.length) pcLoadSectionToControls(pcArr.sections[0]);
    pcPersist(); pcRenderTable();
    showToast('Аранжировка импортирована', null);
  }

  function pcStashFree() {
    pcFreeStash = {
      bpm, beatsPerMeasure, accents: accents.slice(), subdiv, voice, volume, muted,
      polyMode, polyModel, polyLcmOn, polyTrailsOn,
      polyLayers: polyLayers.map((l) => pcLayerSnap(l.pendingN === null ? l.n : l.pendingN, l)),
    };
  }

  function pcRestoreFree() {
    const s = pcFreeStash;
    if (!s) return;
    bpm = s.bpm; beatsPerMeasure = s.beatsPerMeasure; accents = s.accents.slice();
    subdiv = s.subdiv; voice = s.voice; volume = s.volume; muted = s.muted;
    polyModel = s.polyModel; polyLcmOn = s.polyLcmOn; polyTrailsOn = s.polyTrailsOn;
    polyLayers = s.polyLayers.map((l) => makePolyLayer(l.n, l));
    polyMode = s.polyMode;
    meterSelect.value = String(beatsPerMeasure);
    accentPreset.value = Logic.accentPresetOf(accents);
    subdivSelect.value = String(subdiv);
    polyLcmToggle.checked = polyLcmOn;
    polyTrailsToggle.checked = polyTrailsOn;
    applyBpm(bpm, true);
    updateVoiceUI(); renderVolume(); updateMuteUI(); updateGroupings();
    document.body.classList.toggle('poly-on', polyMode);
    polySceneEl.hidden = !polyMode;
    polyPanelEl.hidden = !polyMode;
    modeNormalBtn.setAttribute('aria-pressed', String(!polyMode));
    modePolyBtn.setAttribute('aria-pressed', String(polyMode));
    if (polyMode) { buildPolyRows(); renderPolyMeta(); resetPolyVis(); sizePolyCanvas(); startPolyLoop(); }
    else { stopPolyLoop(); buildBeats(); }
    pcFreeStash = null;
  }

  function pcEnter() {
    if (pcActive) return;
    if (!Entitlements.canUseConstructor()) { showToast('Конструктор — десктопная PRO-фича (экран от 1024px)', null); return; }
    if (syncMode !== 'off') { showToast('Конструктор недоступен при синхронизации — сначала «Стоп синхронизации»', null); return; }
    if (running) stop();
    pcStashFree();
    pcActive = true;
    document.body.classList.add('pc-on');
    pcPanelEl.hidden = false;
    pcToggleFree.setAttribute('aria-pressed', 'false');
    pcToggleCtor.setAttribute('aria-pressed', 'true');
    if (!pcArr) pcLoad();
    pcLoopSelect.value = pcArr.loop;
    pcNameField.value = pcArr.name;
    const sec = pcSelectedSection() || pcArr.sections[0];
    if (sec) pcLoadSectionToControls(sec);
    pcRenderTable();
    renderAuto();
    pcPersist();
  }

  function pcExit() {
    if (!pcActive) return;
    if (running) stop();
    pcActive = false;
    document.body.classList.remove('pc-on');
    pcPanelEl.hidden = true;
    pcToggleFree.setAttribute('aria-pressed', 'true');
    pcToggleCtor.setAttribute('aria-pressed', 'false');
    pcRestoreFree();
    renderAuto();
  }

  // Гейт: ниже 1024px (или будущий lock) — teaser вместо таблицы, тумблер disabled,
  // таблица и её планировщик не монтируются. Свободный/поли/акустика живут на любой ширине.
  function pcApplyGate() {
    const allowed = Entitlements.canUseConstructor();
    pcToggleCtor.disabled = !allowed;
    pcToggleCtor.title = allowed ? '' : 'Конструктор — десктопная PRO-фича (экран от 1024px)';
    pcTeaserEl.hidden = allowed;
    if (!allowed && pcActive) pcExit();
  }

  // --- Воспроизведение конструктора ---

  function pcCaptureBar() {
    const sec = pcArr.sections[pcSecIdx];
    pcBarMeter = sec.meter;
    pcBarBpm = Logic.bpmForBar(pcBarIdx, sec.bars, sec.bpmFrom, sec.bpmTo);
    bpmDisplay.textContent = String(Math.round(pcBarBpm));
    if (debug) console.log('[pc] bar', pcBarIdx, 'bpm', pcBarBpm.toFixed(1), 'sec', pcSecIdx);
  }

  function startConstructor() {
    if (!pcArr.sections.length) { showToast('Добавьте секцию', null); running = false; updateTransport(); return; }
    pcSecIdx = Math.max(0, pcArr.sections.findIndex((s) => s.id === pcSelectedId));
    pcBarIdx = 0; pcBeatIdx = 0;
    const sec = pcArr.sections[pcSecIdx];
    pcLoadSectionToControls(sec);
    pcCaptureBar();
    const t0 = ctx.currentTime + 0.06;
    if (sec.mode === 'poly') {
      polyScheduled.length = 0; polyQueue.length = 0;
      for (const l of polyLayers) { if (l.pendingN !== null) { l.n = l.pendingN; l.pendingN = null; } l.nextIdx = 0; l.startSeq = 0; }
      resetPolyVis();
      if (polyModel === 'meter') { pmBeatTime = t0; pmBeatIdx = 0; pmWindowIdx = -1; pmWindowStart = t0; pmWindowBeats = Math.max(1, polyLcm()); }
      else { polyCycleStart = t0; polyCycleT = pcBarMeter * 60 / pcBarBpm; polyCycleSeq = 0; polyQueue.push({ kind: 'cycle', time: t0, T: polyCycleT, seq: 0 }); }
      startPolyLoop();
    } else {
      pcNextTime = t0;
    }
    startTimer();
    scheduler();
    requestAnimationFrame(visualLoop);
    pcUpdatePlayhead();
    if (debug) console.log('[pc] start section', pcSecIdx, sec.name);
  }

  function pcAdvanceSection(boundary) {
    const next = Logic.nextSectionIndex(pcSecIdx, pcArr.sections.length, pcArr.loop);
    if (next === -1) {
      if (debug) console.log('[pc] arrangement end (once)');
      stop();
      showToast('Аранжировка завершена', null);
      return;
    }
    pcSecIdx = next; pcBarIdx = 0; pcBeatIdx = 0;
    const sec = pcArr.sections[next];
    pcLoadSectionToControls(sec);
    pcCaptureBar();
    if (sec.mode === 'poly') {
      polyScheduled.length = 0;
      for (const l of polyLayers) { if (l.pendingN !== null) { l.n = l.pendingN; l.pendingN = null; } l.nextIdx = 0; }
      if (polyModel === 'meter') { pmBeatTime = boundary; pmBeatIdx = 0; pmWindowIdx = -1; pmWindowStart = boundary; pmWindowBeats = Math.max(1, polyLcm()); }
      else { polyCycleStart = boundary; polyCycleT = pcBarMeter * 60 / pcBarBpm; polyCycleSeq++; for (const l of polyLayers) l.startSeq = polyCycleSeq; polyQueue.push({ kind: 'cycle', time: boundary, T: polyCycleT, seq: polyCycleSeq }); }
      startPolyLoop();
    } else {
      stopPolyLoop();
      pcNextTime = boundary;
    }
    pcUpdatePlayhead();
    if (debug) console.log('[pc] section', next, sec.name, 'bpm', pcBarBpm.toFixed(1), 'loop', pcArr.loop);
  }

  function pcJumpTo(idx) {
    cancelPendingClicks();
    polyQueue.length = 0; polyScheduled.length = 0;
    pcSecIdx = idx; pcBarIdx = 0; pcBeatIdx = 0;
    const sec = pcArr.sections[idx];
    pcLoadSectionToControls(sec);
    pcCaptureBar();
    const t0 = ctx.currentTime + 0.06;
    if (sec.mode === 'poly') {
      for (const l of polyLayers) { if (l.pendingN !== null) { l.n = l.pendingN; l.pendingN = null; } l.nextIdx = 0; l.startSeq = 0; }
      resetPolyVis();
      if (polyModel === 'meter') { pmBeatTime = t0; pmBeatIdx = 0; pmWindowIdx = -1; pmWindowStart = t0; pmWindowBeats = Math.max(1, polyLcm()); }
      else { polyCycleStart = t0; polyCycleT = pcBarMeter * 60 / pcBarBpm; polyCycleSeq = 0; polyQueue.push({ kind: 'cycle', time: t0, T: polyCycleT, seq: 0 }); }
      startPolyLoop();
    } else {
      pcNextTime = t0;
    }
    scheduler();
    pcUpdatePlayhead();
    if (debug) console.log('[pc] jump section', idx, sec.name);
  }

  function scheduleConstructor(horizon) {
    if (polyMode) scheduleConstructorPoly(horizon);
    else scheduleConstructorNormal(horizon);
  }

  function scheduleConstructorNormal(horizon) {
    while (pcNextTime < horizon) {
      const sec = pcArr.sections[pcSecIdx];
      const accent = Boolean(sec.accents[pcBeatIdx]);
      const sub = syncMode === 'off' ? sec.subdiv : 1;
      playVoice(sec.voice, accent ? 'accent' : 'beat', pcNextTime);
      visualQueue.push({ kind: 'beat', beat: pcBeatIdx, time: pcNextTime, accent });
      if (debug) dbgCounts[accent ? 'accent' : 'beat']++;
      if (sub > 1) {
        const spb = 60 / pcBarBpm;
        for (let k = 1; k < sub; k++) {
          const ts = pcNextTime + (k * spb) / sub;
          playVoice(sec.voice, 'sub', ts);
          visualQueue.push({ kind: 'sub', beat: pcBeatIdx, k, time: ts });
          if (debug) { dbgCounts.sub++; console.log('[sub] kind=sub parent=beat beat', pcBeatIdx, 'k', k, 'layer', '-', 'audible', true, 't', ts.toFixed(4)); }
        }
      }
      pcNextTime += 60 / pcBarBpm;
      pcBeatIdx++;
      if (pcBeatIdx >= pcBarMeter) {
        pcBeatIdx = 0;
        pcBarIdx++;
        if (pcBarIdx >= sec.bars) {
          const boundary = pcNextTime;
          pcAdvanceSection(boundary);
          if (!running) return;
          if (polyMode) { scheduleConstructorPoly(horizon); return; }
        } else {
          pcCaptureBar();
        }
        pcUpdatePlayhead();
      }
    }
  }

  function scheduleConstructorPoly(horizon) {
    const now = ctx.currentTime;
    for (let i = polyQueue.length - 1; i >= 0; i--) {
      if (polyQueue[i].time < now - 0.1) {
        const ev = polyQueue.splice(i, 1)[0];
        if (ev.kind === 'cycle' || ev.kind === 'window') applyPolyEvent(ev, now);
      }
    }
    if (polyModel === 'meter') {
      while (pmBeatTime < horizon) {
        const sec = pcArr.sections[pcSecIdx];
        const b = pmBeatIdx;
        const m = Math.max(1, polyLcm());
        if (b % m === 0) { pmWindowIdx++; pmWindowStart = pmBeatTime; pmWindowBeats = m; polyQueue.push({ kind: 'window', time: pmBeatTime, beats: m, idx: pmWindowIdx }); }
        for (let k = 0; k < polyLayers.length; k++) {
          const l = polyLayers[k];
          const j = b % l.n;
          schedulePolyClick(k, l, j, pmBeatTime, b);
          schedulePolySubs(k, l, j, pmBeatTime, 60 / pcBarBpm);
        }
        pmBeatIdx++;
        pcBeatIdx++;
        pmBeatTime += 60 / pcBarBpm;
        if (pcBeatIdx >= pcBarMeter) {
          pcBeatIdx = 0; pcBarIdx++;
          if (pcBarIdx >= sec.bars) {
            pcAdvanceSection(pmBeatTime);
            if (!running) return;
            if (!polyMode) { scheduleConstructorNormal(horizon); return; }
            scheduleConstructorPoly(horizon); return;
          }
          pcCaptureBar();
          pcUpdatePlayhead();
        }
      }
      return;
    }
    while (polyCycleStart + polyCycleT <= horizon) {
      drainPolyCycle(horizon);
      polyCycleStart += polyCycleT;
      polyScheduled.length = 0;
      pcBarIdx++;
      const sec = pcArr.sections[pcSecIdx];
      if (pcBarIdx >= sec.bars) {
        pcAdvanceSection(polyCycleStart);
        if (!running) return;
        if (!polyMode) { scheduleConstructorNormal(horizon); return; }
        scheduleConstructorPoly(horizon); return; // pcAdvanceSection настроил новый цикл; re-dispatch учитывает смену модели
      }
      pcCaptureBar();
      polyCycleT = beatsPerMeasure * 60 / pcBarBpm;
      polyCycleSeq++;
      for (const l of polyLayers) { if (l.pendingN !== null) { l.n = l.pendingN; l.pendingN = null; } l.nextIdx = 0; }
      polyQueue.push({ kind: 'cycle', time: polyCycleStart, T: polyCycleT, seq: polyCycleSeq });
      pcUpdatePlayhead();
    }
    drainPolyCycle(horizon);
  }

  pcToggleFree.addEventListener('click', pcExit);
  pcToggleCtor.addEventListener('click', pcEnter);
  window.addEventListener('resize', pcApplyGate);
  pcAddBtn.addEventListener('click', pcAddSection);
  pcSnapBtn.addEventListener('click', () => {
    const sec = pcSelectedSection();
    if (!sec) return;
    sec.meter = beatsPerMeasure; sec.accents = accents.slice(); sec.subdiv = subdiv; sec.voice = voice;
    sec.bpmFrom = bpm; sec.bpmTo = bpm;
    sec.mode = polyMode ? 'poly' : 'normal';
    if (polyMode) sec.polySnapshot = pcSnapshotLayers();
    pcPersist(); pcRenderTable();
    showToast('Текущая сетка записана в секцию', null);
  });
  pcLoopSelect.addEventListener('change', () => { pcArr.loop = pcLoopSelect.value; pcPersist(); });
  pcNameField.addEventListener('change', () => { pcArr.name = pcNameField.value.trim() || pcArr.name; pcPersist(); });
  pcExportBtn.addEventListener('click', pcExport);
  pcImportBtn.addEventListener('click', () => { pcImportFile.value = ''; pcImportFile.click(); });
  pcImportFile.addEventListener('change', () => { const f = pcImportFile.files && pcImportFile.files[0]; pcImportFile.value = ''; if (f) pcImport(f); });
  pcSeedWarmup.addEventListener('click', () => pcApplySeed('warmup'));
  pcSeedPoly.addEventListener('click', () => pcApplySeed('poly'));
  pcSeedIntervals.addEventListener('click', () => pcApplySeed('intervals'));

  if (debug) {
    window.__polyDebug = {
      state: () => ({
        running,
        mode: polyMode,
        model: polyModel,
        cycleStart: polyCycleStart,
        cycleT: polyCycleT,
        seq: polyCycleSeq,
        pmBeatIdx,
        pmWindowIdx,
        pmWindowBeats,
        now: ctx ? ctx.currentTime : 0,
        kits: kits.map((kit) => ({ id: kit.id, name: kit.name, ready: Boolean(kit.buffer), accent: Boolean(kit.accentBuffer) })),
        layers: polyLayers.map((l, k) => ({
          id: l.id, k, n: l.n, pendingN: l.pendingN, nextIdx: l.nextIdx, startSeq: l.startSeq,
          gain: l.gain, mute: l.mute, solo: l.solo, filter: l.filter, voice: l.voice, target: layerTarget(l),
          accents: l.accents.slice(),
        })),
        hover: polyHover ? { k: polyHover.k, j: polyHover.j } : null,
      vis: polyVis ? {
        cycleStart: polyVis.cycleStart,
        cycleT: polyVis.cycleT,
        coins: polyVis.coins,
        beatIdx: polyVis.beatIdx,
        windowBeats: polyVis.windowBeats,
        effects: polyVis.effects.map((f) => ({ type: f.type, accent: Boolean(f.accent), r0: f.r0, r1: f.r1 })),
        markers: Array.from(polyVis.markers.entries()).map(([id, m]) => ({ id, curJ: m.curJ, prevJ: m.prevJ, trail: m.trail.length })),
      } : null,
      }),
      geom: () => polyGeom(),
      vertex: (k, j, n) => vertexPos(polyGeom(), k, j, n),
      canvas: () => ({ w: polyCanvas.width, h: polyCanvas.height, dpr: polySize.dpr, cssW: polySize.w }),
      counts: () => Object.assign({}, dbgCounts),
      resetCounts: () => { dbgCounts.beat = 0; dbgCounts.accent = 0; dbgCounts.sub = 0; dbgCounts.polySub = 0; },
      subdiv: () => ({ normal: subdiv, effective: effectiveSubdiv(), layers: polyLayers.map((l) => l.subdiv) }),
      pc: () => ({
        active: pcActive, secIdx: pcSecIdx, barIdx: pcBarIdx, beatIdx: pcBeatIdx,
        barBpm: pcBarBpm, barMeter: pcBarMeter, selected: pcSelectedId,
        loop: pcArr ? pcArr.loop : null, sections: pcArr ? pcArr.sections.length : 0,
        arrangement: pcArr,
      }),
    };
  }

  buildBeats();
  updateGroupings();
  applyBpm(bpm, true);
  updateTransport();
  loadSound();
  subdivSelect.value = String(subdiv);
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
  loadPoly();
  loadKits();
  pcLoad();
  pcApplyGate();
  renderPractice();
  renderAuto();
  setInterval(() => {
    renderPractice();
    renderAuto();
    micLevelEl.style.width = Math.min(100, Math.round(micLevel * 300)) + '%';
  }, UI_EVERY_MS);
})();