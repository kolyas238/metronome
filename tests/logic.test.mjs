import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const L = require('../logic.js');

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

test('сетка: beatInterval и barDuration', () => {
  close(L.beatInterval(120), 0.5);
  close(L.barDuration(120, 4), 2);
  close(L.barDuration(90, 3), 2);
});

test('границы тактов: beatTimes и barStarts', () => {
  assert.deepEqual(L.beatTimes(1, 120, 4), [1, 1.5, 2, 2.5]);
  assert.deepEqual(L.barStarts(0, 120, 4, 3), [0, 2, 4]);
  const starts = L.barStarts(0.06, 120, 4, 4);
  close(starts[3] - starts[2], 2);
});

test('ramp: bpmForBar endpoints и середина', () => {
  close(L.bpmForBar(0, 4, 90, 120), 90);
  close(L.bpmForBar(3, 4, 90, 120), 120);
  close(L.bpmForBar(1, 4, 90, 120), 100);
  close(L.bpmForBar(2, 4, 90, 120), 110);
});

test('ramp: константа и один такт', () => {
  close(L.bpmForBar(0, 1, 90, 120), 90);
  close(L.bpmForBar(5, 8, 100, 100), 100);
  close(L.bpmForBar(0, 4, 120, 120), 120);
});

test('ramp: rampBarStarts накапливает per-bar длительности', () => {
  const sec = { bars: 3, meter: 4, bpmFrom: 120, bpmTo: 120 };
  assert.deepEqual(L.rampBarStarts(0, sec), [0, 2, 4]);
  const ramp = { bars: 2, meter: 4, bpmFrom: 120, bpmTo: 60 };
  const starts = L.rampBarStarts(0, ramp);
  close(starts[0], 0);
  close(starts[1], L.barDuration(120, 4)); // такт 0 @120 = 2 с
});

test('ramp: sectionDuration сумма тактов', () => {
  close(L.sectionDuration({ bars: 4, meter: 4, bpmFrom: 120, bpmTo: 120 }), 8);
  const ramp = { bars: 2, meter: 4, bpmFrom: 120, bpmTo: 60 };
  close(L.sectionDuration(ramp), 2 + 4); // такт0 @120=2с, такт1 @60=4с
});

test('LCM: gcd/lcm/lcmOf', () => {
  assert.equal(L.gcd(12, 8), 4);
  assert.equal(L.lcm(4, 3), 12);
  assert.equal(L.lcmOf([4, 3]), 12);
  assert.equal(L.lcmOf([4, 6]), 12);
  assert.equal(L.lcmOf([2, 3, 4]), 12);
});

test('совпадения: 4:3 → 1, 4:2 → 2, 7:8 → 1', () => {
  assert.equal(L.countCycleCoincidences([4, 3], 2), 1);
  assert.equal(L.countCycleCoincidences([4, 2], 2), 2);
  assert.equal(L.countCycleCoincidences([7, 8], 2), 1);
  assert.equal(L.countCycleCoincidences([3], 2), 0);
});

test('audible-фильтр: все / сильные / слабые', () => {
  assert.equal(L.isAudible('all', true), true);
  assert.equal(L.isAudible('all', false), true);
  assert.equal(L.isAudible('strong', true), true);
  assert.equal(L.isAudible('strong', false), false);
  assert.equal(L.isAudible('weak', true), false);
  assert.equal(L.isAudible('weak', false), true);
});

test('сабдивижены: offsets и times', () => {
  assert.deepEqual(L.subOffsets(0.5, 1), []);
  assert.deepEqual(L.subOffsets(0.5, 2), [0.25]);
  close(L.subOffsets(0.5, 3)[0], 0.5 / 3);
  close(L.subOffsets(0.5, 3)[1], 1.0 / 3);
  assert.deepEqual(L.subTimes(1, 0.5, 4), [1.125, 1.25, 1.375]);
  assert.equal(L.subTimes(0, 0.5, 4).length, 3);
});

test('акценты: пресеты и обратное определение', () => {
  assert.deepEqual(L.accentsFromPreset('first', 4), [true, false, false, false]);
  assert.deepEqual(L.accentsFromPreset('all', 3), [true, true, true]);
  assert.deepEqual(L.accentsFromPreset('none', 2), [false, false]);
  assert.equal(L.accentPresetOf([true, false, false]), 'first');
  assert.equal(L.accentPresetOf([true, true]), 'all');
  assert.equal(L.accentPresetOf([false, false]), 'none');
  assert.equal(L.accentPresetOf([false, true]), 'custom');
});

test('loop: chain / section / once', () => {
  assert.equal(L.nextSectionIndex(0, 3, 'chain'), 1);
  assert.equal(L.nextSectionIndex(2, 3, 'chain'), 0);
  assert.equal(L.nextSectionIndex(1, 3, 'section'), 1);
  assert.equal(L.nextSectionIndex(0, 3, 'once'), 1);
  assert.equal(L.nextSectionIndex(2, 3, 'once'), -1);
  assert.equal(L.nextSectionIndex(0, 0, 'chain'), -1);
});

test('normalizeSection: клампы и дефолты', () => {
  const s = L.normalizeSection({ id: 'x', bars: 999, meter: 7, bpmFrom: 10, bpmTo: 999, subdiv: 9 }, 4);
  assert.equal(s.bars, 64);
  assert.equal(s.meter, 7);
  assert.equal(s.bpmFrom, 30);
  assert.equal(s.bpmTo, 240);
  assert.equal(s.subdiv, 4);
  assert.equal(s.accents.length, 7);
  const d = L.normalizeSection({}, 4);
  assert.equal(d.bars, 4);
  assert.equal(d.meter, 4);
  assert.equal(d.bpmFrom, 120);
  assert.equal(d.mode, 'normal');
});

test('validateArrangement: валидная и битая', () => {
  const good = L.validateArrangement({
    name: 'Test', loop: 'once',
    sections: [{ id: 'a', bars: 4, meter: 4, bpmFrom: 120, bpmTo: 120 }],
  });
  assert.equal(good.ok, true);
  assert.equal(good.value.loop, 'once');
  assert.equal(good.value.sections.length, 1);
  assert.equal(L.validateArrangement(null).ok, false);
  assert.equal(L.validateArrangement({}).ok, false);
  assert.equal(L.validateArrangement({ sections: [{}] }).ok, false); // нет id
  assert.equal(L.validateArrangement({ sections: 'x' }).ok, false);
});

test('arrangementDuration: сумма секций', () => {
  const secs = [
    { bars: 4, meter: 4, bpmFrom: 120, bpmTo: 120 },
    { bars: 2, meter: 3, bpmFrom: 120, bpmTo: 120 },
  ];
  close(L.arrangementDuration(secs), 8 + 3);
});
