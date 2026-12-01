'use strict';

// Node-харнесс: шимы браузера + Web Audio, реальный планировщик app.js.
// Проверяет counts кликов: 4/4@120 деление 4 → 16, деление 3 → 12, поли-слой 3×2 → 6.
// Запуск: node test/subdivisions.test.js

const fs = require('fs');
const path = require('path');
const assert = require('assert');

function makeCtx2d() {
  const noop = () => {};
  return {
    setTransform: noop, clearRect: noop, beginPath: noop, arc: noop, stroke: noop,
    fill: noop, moveTo: noop, lineTo: noop, closePath: noop, fillRect: noop,
    save: noop, restore: noop, translate: noop, rotate: noop, scale: noop,
    fillStyle: '', strokeStyle: '', lineWidth: 1, shadowColor: '', shadowBlur: 0, lineCap: '',
  };
}

function makeEl(tag) {
  const children = [];
  const listeners = {};
  const el = {
    tagName: String(tag || 'div').toUpperCase(),
    children,
    dataset: {},
    style: { setProperty() {}, removeProperty() {} },
    classList: {
      _s: new Set(),
      add(...c) { c.forEach((x) => this._s.add(x)); },
      remove(...c) { c.forEach((x) => this._s.delete(x)); },
      toggle(c, f) { if (f === undefined) f = !this._s.has(c); if (f) this._s.add(c); else this._s.delete(c); return f; },
      contains(c) { return this._s.has(c); },
    },
    _text: '', _html: '',
    value: '', hidden: false, disabled: false, checked: false, type: '',
    offsetWidth: 100, offsetHeight: 20, clientWidth: 300, clientHeight: 300,
    setAttribute() {}, getAttribute() { return null; }, removeAttribute() {},
    addEventListener(t, f) { (listeners[t] = listeners[t] || []).push(f); },
    removeEventListener() {},
    appendChild(c) { children.push(c); return c; },
    append(...c) { children.push(...c); },
    replaceWith() {}, focus() {}, select() {}, blur() {},
    querySelector() { return makeEl('div'); },
    querySelectorAll() { return []; },
    getContext() { return makeCtx2d(); },
    getBoundingClientRect() { return { left: 0, top: 0, width: 300, height: 300 }; },
    _listeners: listeners,
    fire(t, ev) { (listeners[t] || []).forEach((f) => f(ev || { target: el, preventDefault() {}, stopPropagation() {} })); },
  };
  Object.defineProperty(el, 'textContent', { get() { return el._text; }, set(v) { el._text = String(v); children.length = 0; } });
  Object.defineProperty(el, 'innerHTML', { get() { return el._html; }, set(v) { el._html = String(v); children.length = 0; } });
  return el;
}

function param(v) {
  return {
    value: v,
    setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {},
    cancelScheduledValues() {}, setTargetAtTime() {},
  };
}

const audioInstances = [];
class FakeAudioContext {
  constructor() {
    this.currentTime = 0;
    this.state = 'running';
    this.sampleRate = 44100;
    this.destination = {};
    this.audioWorklet = { addModule: () => Promise.resolve() };
    audioInstances.push(this);
  }
  resume() { this.state = 'running'; return Promise.resolve(); }
  createGain() { return { gain: param(1), connect() {}, disconnect() {} }; }
  createOscillator() { return { type: 'sine', frequency: param(440), connect() {}, disconnect() {}, start() {}, stop() {}, onended: null }; }
  createBiquadFilter() { return { type: 'bandpass', frequency: param(1000), Q: param(1), connect() {}, disconnect() {} }; }
  createBufferSource() { return { buffer: null, playbackRate: param(1), connect() {}, disconnect() {}, start() {}, stop() {}, onended: null }; }
  createBuffer(ch, len, sr) { return { numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: () => new Float32Array(len) }; }
}

const workerInstances = [];
class FakeWorker {
  constructor() { this.onmessage = null; workerInstances.push(this); }
  postMessage() {}
  terminate() {}
}

function setupEnv(lsSeed) {
  const els = new Map();
  const store = new Map(Object.entries(lsSeed || {}));
  const document = {
    hidden: false,
    body: makeEl('body'),
    getElementById(id) { if (!els.has(id)) els.set(id, makeEl('div')); return els.get(id); },
    createElement(tag) { return makeEl(tag); },
    addEventListener() {}, removeEventListener() {},
  };
  const g = globalThis;
  g.window = g;
  g.document = document;
  g.location = { search: '?debug=1' };
  Object.defineProperty(g, 'navigator', { value: { mediaDevices: { getUserMedia: () => Promise.reject(new Error('no mic')) } }, configurable: true, writable: true });
  g.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  g.AudioContext = FakeAudioContext;
  g.webkitAudioContext = FakeAudioContext;
  g.Worker = FakeWorker;
  g.devicePixelRatio = 1;
  g.innerWidth = 1440;
  g.requestAnimationFrame = () => 0;
  g.cancelAnimationFrame = () => {};
  g.URL = g.URL || {};
  g.URL.createObjectURL = () => 'blob:fake';
  g.addEventListener = () => {};
  g.removeEventListener = () => {};
  g.setInterval = () => 1;
  g.clearInterval = () => {};
  g.setTimeout = () => 1;
  g.clearTimeout = () => {};
  g.indexedDB = undefined;
  g.__els = els;
  g.__store = store;
  return { els, store };
}

function loadApp() {
  globalThis.Entitlements = require('../entitlements.js');
  globalThis.Logic = require('../logic.js');
  const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  // eslint-disable-next-line no-eval
  eval(src);
}

const tick = () => new Promise((r) => setImmediate(r));

function drive(ctx, worker, until, step) {
  while (ctx.currentTime < until) {
    ctx.currentTime = Math.min(until, ctx.currentTime + step);
    worker.onmessage();
  }
}

async function normalCase(subdiv, expectedTotal, expectedSubs) {
  audioInstances.length = 0; workerInstances.length = 0;
  setupEnv({});
  loadApp();
  await tick();
  const dbg = globalThis.__polyDebug;
  const els = globalThis.__els;
  const sel = els.get('subdiv');
  sel.value = String(subdiv);
  sel.fire('change');
  dbg.resetCounts();
  els.get('startBtn').fire('click');
  await tick(); await tick();
  const ctx = audioInstances[audioInstances.length - 1];
  const worker = workerInstances[workerInstances.length - 1];
  assert.ok(worker && worker.onmessage, 'worker scheduler должен быть подключён');
  // 4 доли @120 = 2 с; старт на 0.06. Двигаем часы так, чтобы запланировать ровно 4 доли (до 2.06).
  drive(ctx, worker, 1.5, 0.05);
  const c = dbg.counts();
  const mains = c.beat + c.accent;
  const total = mains + c.sub;
  console.log(`[normal subdiv=${subdiv}] mains=${mains} (accent=${c.accent}, beat=${c.beat}) subs=${c.sub} total=${total}`);
  assert.strictEqual(mains, 4, 'ожидалось 4 основных доли');
  assert.strictEqual(c.sub, expectedSubs, `ожидалось ${expectedSubs} сабов`);
  assert.strictEqual(total, expectedTotal, `ожидалось ${expectedTotal} кликов за такт`);
  assert.strictEqual(dbg.subdiv().effective, subdiv, 'effective subdiv');
}

async function polyCase() {
  audioInstances.length = 0; workerInstances.length = 0;
  const seed = {
    'metronome.poly': JSON.stringify({
      enabled: true, model: 'rhythm', lcm: false, trails: true,
      layers: [{ n: 3, subdiv: 2, gain: 80, mute: false, solo: false, filter: 'all', accents: [true, false, false] }],
    }),
  };
  setupEnv(seed);
  loadApp();
  await tick(); await tick();
  const dbg = globalThis.__polyDebug;
  const els = globalThis.__els;
  assert.strictEqual(dbg.state().mode, true, 'поли-режим должен включиться из localStorage');
  assert.strictEqual(dbg.subdiv().layers[0], 2, 'саб слоя = 2');
  dbg.resetCounts();
  els.get('startBtn').fire('click');
  await tick(); await tick();
  const ctx = audioInstances[audioInstances.length - 1];
  const worker = workerInstances[workerInstances.length - 1];
  // Цикл T = 4*60/120 = 2 с, старт 0.06. Планируем ровно один цикл (3 вершины + 3 саба), до rollover 2.06.
  drive(ctx, worker, 1.5, 0.05);
  const c = dbg.counts();
  const mains = c.beat + c.accent;
  const total = mains + c.polySub;
  console.log(`[poly layer n=3 subdiv=2] mains=${mains} polySub=${c.polySub} total=${total}`);
  assert.strictEqual(mains, 3, 'ожидалось 3 основных клика слоя');
  assert.strictEqual(c.polySub, 3, 'ожидалось 3 саба слоя');
  assert.strictEqual(total, 6, 'ожидалось 6 кликов за цикл');
}

async function filterCase() {
  // Фильтр «А» (strong): сабы слабых долей заглушены (audible=false), звук не создаётся.
  audioInstances.length = 0; workerInstances.length = 0;
  const seed = {
    'metronome.poly': JSON.stringify({
      enabled: true, model: 'rhythm',
      layers: [{ n: 3, subdiv: 2, gain: 80, filter: 'strong', accents: [true, false, false] }],
    }),
  };
  setupEnv(seed);
  loadApp();
  await tick(); await tick();
  const dbg = globalThis.__polyDebug;
  const els = globalThis.__els;
  dbg.resetCounts();
  els.get('startBtn').fire('click');
  await tick(); await tick();
  const ctx = audioInstances[audioInstances.length - 1];
  const worker = workerInstances[workerInstances.length - 1];
  drive(ctx, worker, 1.5, 0.05);
  const c = dbg.counts();
  // Слышим только акцентную вершину (j=0) и её саб; слабые j=1,2 и их сабы заглушены.
  console.log(`[poly filter=strong] mains=${c.beat + c.accent} polySub=${c.polySub}`);
  assert.strictEqual(c.accent, 1, 'слышим только 1 акцент');
  assert.strictEqual(c.beat, 0, 'слабые доли заглушены');
  assert.strictEqual(c.polySub, 1, 'слышим только саб акцентной доли');
}

async function syncForceCase() {
  // В синк-режиме деление принудительно 1.
  audioInstances.length = 0; workerInstances.length = 0;
  setupEnv({ 'metronome.sound': JSON.stringify({ volume: 80, muted: false, voice: 'click', subdiv: 4 }) });
  loadApp();
  await tick();
  const dbg = globalThis.__polyDebug;
  const els = globalThis.__els;
  assert.strictEqual(dbg.subdiv().normal, 4, 'хранится деление 4');
  els.get('modeHost').fire('click');
  await tick();
  assert.strictEqual(dbg.subdiv().effective, 1, 'в синк-режиме effective=1');
  assert.strictEqual(els.get('subdiv').disabled, true, 'селект деления заблокирован');
  assert.strictEqual(els.get('subdivHint').hidden, false, 'подсказка видна');
  console.log('[sync host] effective subdiv forced to 1, select disabled, hint shown');
}

async function onTheFlyCase() {
  // Смена деления на лету: основные доли не двоются и не пропадают, сабы входят со следующей доли.
  audioInstances.length = 0; workerInstances.length = 0;
  setupEnv({});
  loadApp();
  await tick();
  const dbg = globalThis.__polyDebug;
  const els = globalThis.__els;
  dbg.resetCounts();
  els.get('startBtn').fire('click');
  await tick(); await tick();
  const ctx = audioInstances[audioInstances.length - 1];
  const worker = workerInstances[workerInstances.length - 1];
  drive(ctx, worker, 0.8, 0.05); // доли 0 и 1 с делением 1
  const before = dbg.counts();
  const sel = els.get('subdiv');
  sel.value = '4';
  sel.fire('change');
  drive(ctx, worker, 1.5, 0.05); // доли 2 и 3 с делением 4
  const c = dbg.counts();
  const mains = c.beat + c.accent;
  console.log(`[on-the-fly 1→4] mains=${mains} subs=${c.sub} (до смены subs=${before.sub})`);
  assert.strictEqual(mains, 4, 'ровно 4 основных доли, без дублей и дыр');
  assert.strictEqual(before.sub, 0, 'до смены сабов нет');
  assert.strictEqual(c.sub, 6, 'после смены 2 доли × 3 саба = 6');
}

function pcSetup(seedBtn) {
  audioInstances.length = 0; workerInstances.length = 0;
  setupEnv({});
  loadApp();
  const dbg = globalThis.__polyDebug;
  const els = globalThis.__els;
  els.get('pcCtor').fire('click');
  els.get(seedBtn).fire('click');
  return { dbg, els };
}

async function pcRampCase() {
  const { dbg, els } = pcSetup('pcSeedWarmup');
  await tick();
  assert.strictEqual(dbg.pc().active, true, 'конструктор активен');
  assert.strictEqual(dbg.pc().sections, 1, 'сид разминки — 1 секция');
  dbg.resetCounts();
  els.get('startBtn').fire('click');
  await tick(); await tick();
  const ctx = audioInstances[audioInstances.length - 1];
  const worker = workerInstances[workerInstances.length - 1];
  const bars = [];
  let lastKey = '';
  while (ctx.currentTime < 20) {
    ctx.currentTime += 0.05;
    worker.onmessage();
    const p = dbg.pc();
    const key = p.secIdx + ':' + p.barIdx;
    if (key !== lastKey) { bars.push({ sec: p.secIdx, bar: p.barIdx, bpm: p.barBpm }); lastKey = key; }
  }
  const firstPass = bars.slice(0, 8);
  console.log('[pc ramp] per-bar bpm:', firstPass.map((b) => b.bpm.toFixed(1)).join(' '));
  assert.ok(Math.abs(firstPass[0].bpm - 90) < 0.01, 'такт 0 = 90');
  assert.ok(Math.abs(firstPass[7].bpm - 120) < 0.01, 'такт 7 = 120');
  assert.ok(bars.length > 8 && bars[8].bar === 0, 'chain: возврат в начало секции');
}

async function pcChainCase() {
  const { dbg, els } = pcSetup('pcSeedIntervals');
  await tick();
  assert.strictEqual(dbg.pc().sections, 4, 'сид интервалы — 4 секции');
  dbg.resetCounts();
  els.get('startBtn').fire('click');
  await tick(); await tick();
  const ctx = audioInstances[audioInstances.length - 1];
  const worker = workerInstances[workerInstances.length - 1];
  const visited = new Set();
  let lastSec = -1;
  const order = [];
  while (ctx.currentTime < 35) {
    ctx.currentTime += 0.05;
    worker.onmessage();
    const s = dbg.pc().secIdx;
    visited.add(s);
    if (s !== lastSec) { order.push(s); lastSec = s; }
  }
  const c = dbg.counts();
  console.log(`[pc chain] порядок секций: ${order.join('→')} · mains=${c.beat + c.accent} subs=${c.sub}`);
  assert.deepEqual([...visited].sort(), [0, 1, 2, 3], 'все 4 секции сыграны');
  assert.ok(order.length >= 5 && order[4] === 0, 'chain: переход 0→1→2→3→0');
  assert.ok(c.beat + c.accent >= 64, 'минимум 64 основных клика за полный круг');
}

async function pcOnceCase() {
  const { dbg, els } = pcSetup('pcSeedIntervals');
  await tick();
  els.get('pcLoop').value = 'once';
  els.get('pcLoop').fire('change');
  els.get('startBtn').fire('click');
  await tick(); await tick();
  const ctx = audioInstances[audioInstances.length - 1];
  const worker = workerInstances[workerInstances.length - 1];
  while (ctx.currentTime < 40 && dbg.state().running) {
    ctx.currentTime += 0.05;
    worker.onmessage();
  }
  console.log(`[pc once] running=${dbg.state().running} secIdx=${dbg.pc().secIdx}`);
  assert.strictEqual(dbg.state().running, false, 'once: остановка в конце');
  assert.strictEqual(dbg.pc().secIdx, 3, 'остановились на последней секции');
}

async function pcJumpCase() {
  const { dbg, els } = pcSetup('pcSeedIntervals');
  await tick();
  els.get('startBtn').fire('click');
  await tick(); await tick();
  const ctx = audioInstances[audioInstances.length - 1];
  const worker = workerInstances[workerInstances.length - 1];
  drive(ctx, worker, 3, 0.05);
  assert.strictEqual(dbg.pc().secIdx, 0, 'играем первую секцию');
  const rows = els.get('pcTable').children;
  rows[2].fire('click'); // вторая секция (children[0] — header)
  assert.strictEqual(dbg.pc().secIdx, 1, 'прыжок во вторую секцию');
  assert.strictEqual(dbg.pc().barIdx, 0, 'прыжок в начало секции');
  console.log('[pc jump] клик по строке при игре → прыжок в её начало');
}

async function pcPolyCase() {
  const { dbg, els } = pcSetup('pcSeedPoly');
  await tick();
  assert.strictEqual(dbg.pc().sections, 2, 'поли-сид — 2 секции');
  dbg.resetCounts();
  els.get('startBtn').fire('click');
  await tick(); await tick();
  const ctx = audioInstances[audioInstances.length - 1];
  const worker = workerInstances[workerInstances.length - 1];
  const visited = new Set();
  while (ctx.currentTime < 25) {
    ctx.currentTime += 0.05;
    worker.onmessage();
    visited.add(dbg.pc().secIdx);
  }
  const c = dbg.counts();
  console.log(`[pc poly] секции: ${[...visited].sort().join(',')} · mains=${c.beat + c.accent} polySub=${c.polySub}`);
  assert.deepEqual([...visited].sort(), [0, 1], 'обе поли-секции сыграны');
  assert.ok(c.beat + c.accent > 20, 'поли-клики звучат');
}

async function pcGateCase() {
  // Ниже 1024: teaser, тумблер disabled, конструктор не монтируется.
  audioInstances.length = 0; workerInstances.length = 0;
  setupEnv({});
  globalThis.innerWidth = 900;
  loadApp();
  await tick();
  const dbg = globalThis.__polyDebug;
  const els = globalThis.__els;
  assert.strictEqual(els.get('pcCtor').disabled, true, 'тумблер конструктора заблокирован');
  assert.strictEqual(els.get('pcTeaser').hidden, false, 'teaser виден');
  els.get('pcCtor').fire('click');
  await tick();
  assert.strictEqual(dbg.pc().active, false, 'конструктор не включился ниже 1024');
  console.log('[pc gate 900] teaser shown, toggle disabled, constructor not mounted');
  // Десктоп: конструктор доступен.
  audioInstances.length = 0; workerInstances.length = 0;
  setupEnv({});
  globalThis.innerWidth = 1024;
  loadApp();
  await tick();
  const els2 = globalThis.__els;
  assert.strictEqual(els2.get('pcCtor').disabled, false, 'на 1024 тумблер активен');
  assert.strictEqual(els2.get('pcTeaser').hidden, true, 'на 1024 teaser скрыт');
  console.log('[pc gate 1024] toggle enabled, teaser hidden');
}

(async () => {
  await normalCase(4, 16, 12);
  await normalCase(3, 12, 8);
  await polyCase();
  await filterCase();
  await syncForceCase();
  await onTheFlyCase();
  await pcRampCase();
  await pcChainCase();
  await pcOnceCase();
  await pcJumpCase();
  await pcPolyCase();
  await pcGateCase();
  console.log('\nALL SUBDIVISION + PATTERN CONSTRUCTOR + GATE CHECKS PASSED');
})().catch((err) => { console.error('TEST FAILED:', err); process.exit(1); });
