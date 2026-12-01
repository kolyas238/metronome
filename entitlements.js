'use strict';

// Гейт конструктора: десктопная PRO-фича. UMD (window.Entitlements / module.exports).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Entitlements = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const MIN_WIDTH = 1024;
  // Заглушка под будущий paywall: пока подписка всегда активна.
  const SUBSCRIBED = true;

  // viewport ≥ 1024px И флаг подписки. width можно передать для тестов.
  function canUseConstructor(width) {
    const w = typeof width === 'number'
      ? width
      : (typeof window !== 'undefined' && typeof window.innerWidth === 'number' ? window.innerWidth : 0);
    return w >= MIN_WIDTH && SUBSCRIBED;
  }

  return { canUseConstructor, MIN_WIDTH };
});
