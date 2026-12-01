'use strict';

// Чистая логика метронома и конструктора паттернов. Без DOM и Web Audio.
// UMD: window.Logic в браузере, module.exports в Node (тесты node:test).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const METERS = [2, 3, 4, 5, 6, 7];
  const LOOP_MODES = ['chain', 'section', 'once'];
  const COIN_EPS = 0.005;

  function clampNum(value, min, max, fallback) {
    const x = Number(value);
    return Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : fallback;
  }

  function gcd(a, b) {
    a = Math.abs(a); b = Math.abs(b);
    while (b) { const t = a % b; a = b; b = t; }
    return a;
  }

  function lcm(a, b) {
    if (!a || !b) return 0;
    return (a / gcd(a, b)) * b;
  }

  function lcmOf(ns) {
    let m = 1;
    for (const n of ns) m = lcm(m, n);
    return m;
  }

  function beatInterval(bpm) {
    return 60 / bpm;
  }

  function barDuration(bpm, meter) {
    return meter * 60 / bpm;
  }

  // Линейный ramp по тактам: такт 0 = from, последний такт = to.
  function bpmForBar(bar, bars, from, to) {
    if (bars <= 1 || from === to) return from;
    const b = Math.min(bars - 1, Math.max(0, bar));
    return from + (to - from) * (b / (bars - 1));
  }

  function beatTimes(start, bpm, meter) {
    const spb = beatInterval(bpm);
    const out = [];
    for (let i = 0; i < meter; i++) out.push(start + i * spb);
    return out;
  }

  function barStarts(start, bpm, meter, bars) {
    const d = barDuration(bpm, meter);
    const out = [];
    for (let b = 0; b < bars; b++) out.push(start + b * d);
    return out;
  }

  // Старты тактов секции с ramp: каждый такт своей длительности.
  function rampBarStarts(start, sec) {
    const out = [];
    let t = start;
    for (let b = 0; b < sec.bars; b++) {
      out.push(t);
      t += barDuration(bpmForBar(b, sec.bars, sec.bpmFrom, sec.bpmTo), sec.meter);
    }
    return out;
  }

  function subOffsets(span, subdiv) {
    const out = [];
    for (let k = 1; k < subdiv; k++) out.push((k * span) / subdiv);
    return out;
  }

  function subTimes(t, span, subdiv) {
    return subOffsets(span, subdiv).map((d) => t + d);
  }

  function isAudible(filter, accent) {
    return filter === 'all' || (filter === 'strong' ? Boolean(accent) : !accent);
  }

  function coincides(t1, t2, eps) {
    return Math.abs(t1 - t2) <= (eps === undefined ? COIN_EPS : eps);
  }

  // Совпадения кликов разных слоёв за цикл T (включая общий старт).
  function countCycleCoincidences(ns, T, eps) {
    const e = eps === undefined ? COIN_EPS : eps;
    const clicks = [];
    ns.forEach((n, k) => {
      for (let j = 0; j < n; j++) clicks.push({ k, t: (j * T) / n });
    });
    let count = 0;
    for (let i = 0; i < clicks.length; i++) {
      for (let j = i + 1; j < clicks.length; j++) {
        if (clicks[i].k !== clicks[j].k && coincides(clicks[i].t, clicks[j].t, e)) count++;
      }
    }
    return count;
  }

  function accentsFromPreset(preset, n) {
    return Array.from({ length: n }, (_, i) => preset === 'all' || (preset === 'first' && i === 0));
  }

  function accentPresetOf(accents) {
    if (accents.every(Boolean)) return 'all';
    if (accents.every((a) => !a)) return 'none';
    if (accents[0] && accents.slice(1).every((a) => !a)) return 'first';
    return 'custom';
  }

  function sectionDuration(sec) {
    let total = 0;
    for (let b = 0; b < sec.bars; b++) {
      total += barDuration(bpmForBar(b, sec.bars, sec.bpmFrom, sec.bpmTo), sec.meter);
    }
    return total;
  }

  function arrangementDuration(sections) {
    return sections.reduce((s, sec) => s + sectionDuration(sec), 0);
  }

  // -1 = конец аранжировки (для once).
  function nextSectionIndex(idx, count, loop) {
    if (count <= 0) return -1;
    if (loop === 'section') return idx;
    if (loop === 'once') return idx + 1 < count ? idx + 1 : -1;
    return (idx + 1) % count; // chain
  }

  function normalizeSection(raw, fallbackMeter) {
    const o = raw || {};
    const meter = METERS.includes(Number(o.meter)) ? Number(o.meter) : (fallbackMeter || 4);
    const bars = Math.round(clampNum(o.bars, 1, 64, 4));
    const bpmFrom = Math.round(clampNum(o.bpmFrom, 30, 240, 120));
    const bpmTo = Math.round(clampNum(o.bpmTo, 30, 240, bpmFrom));
    const subdiv = Math.round(clampNum(o.subdiv, 1, 4, 1));
    const accents = Array.from({ length: meter }, (_, i) => Boolean(Array.isArray(o.accents) ? o.accents[i] : i === 0));
    const mode = o.mode === 'poly' ? 'poly' : 'normal';
    return {
      id: typeof o.id === 'string' && o.id ? o.id : null,
      name: typeof o.name === 'string' && o.name ? o.name.slice(0, 40) : 'Секция',
      bars,
      meter,
      bpmFrom,
      bpmTo,
      subdiv,
      accents,
      voice: typeof o.voice === 'string' && o.voice ? o.voice : 'click',
      mode,
      polySnapshot: mode === 'poly' && o.polySnapshot ? o.polySnapshot : null,
    };
  }

  function validateArrangement(raw) {
    if (!raw || typeof raw !== 'object') return { ok: false, error: 'Не объект аранжировки' };
    if (!Array.isArray(raw.sections)) return { ok: false, error: 'Нет списка секций' };
    if (raw.sections.length > 64) return { ok: false, error: 'Слишком много секций (максимум 64)' };
    const loop = LOOP_MODES.includes(raw.loop) ? raw.loop : 'chain';
    const sections = [];
    for (const s of raw.sections) {
      if (!s || typeof s !== 'object') return { ok: false, error: 'Битая секция' };
      const sec = normalizeSection(s, 4);
      if (!sec.id) return { ok: false, error: 'Секция без id' };
      sections.push(sec);
    }
    return {
      ok: true,
      value: {
        name: typeof raw.name === 'string' && raw.name ? raw.name.slice(0, 40) : 'Аранжировка',
        loop,
        sections,
      },
    };
  }

  return {
    METERS,
    LOOP_MODES,
    COIN_EPS,
    clampNum,
    gcd,
    lcm,
    lcmOf,
    beatInterval,
    barDuration,
    bpmForBar,
    beatTimes,
    barStarts,
    rampBarStarts,
    subOffsets,
    subTimes,
    isAudible,
    coincides,
    countCycleCoincidences,
    accentsFromPreset,
    accentPresetOf,
    sectionDuration,
    arrangementDuration,
    nextSectionIndex,
    normalizeSection,
    validateArrangement,
  };
});
