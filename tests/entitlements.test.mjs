import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const E = require('../entitlements.js');

test('гейт: десктопные ширины разрешают конструктор', () => {
  assert.equal(E.canUseConstructor(1440), true);
  assert.equal(E.canUseConstructor(1280), true);
  assert.equal(E.canUseConstructor(1024), true);
});

test('гейт: ниже 1024 — teaser вместо таблицы', () => {
  assert.equal(E.canUseConstructor(1023), false);
  assert.equal(E.canUseConstructor(900), false);
  assert.equal(E.canUseConstructor(768), false);
  assert.equal(E.canUseConstructor(390), false);
  assert.equal(E.canUseConstructor(0), false);
});

test('гейт: MIN_WIDTH = 1024', () => {
  assert.equal(E.MIN_WIDTH, 1024);
});
