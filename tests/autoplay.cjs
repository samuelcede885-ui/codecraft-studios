// Uso: node tests/autoplay.cjs  (requiere vite preview en http://localhost:4173/)
const { chromium } = require('playwright');
const URL = 'http://localhost:4173/'; const out = [];
const check = (n, ok, x='') => out.push(`${ok ? 'PASS' : 'FAIL'}  ${n}${x ? '  — ' + x : ''}`);
(async () => {
  const b = await chromium.launch(); const name = (p) => p.locator('.hero__product-name').innerText();
  let p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto(URL); await p.waitForTimeout(400);
  check('First cake is Chocolate', (await name(p)) === 'Chocolate');
  const st = await p.locator('.hero__stage').boundingBox();
  await p.mouse.move(st.x + st.width / 2, st.y + st.height / 2); // ratón sobre las tortas (no sobre el bloque de controles)
  await p.waitForTimeout(4800);
  check('Advances alone even with mouse over the cakes', (await name(p)) === 'Lemon Pie');
  await p.getByRole('button', { name: 'Cake Box siguiente' }).click(); // foco (no visible) queda en la flecha
  check('Arrow still works', (await name(p)) === 'Tiramisú');
  await p.waitForTimeout(6600);
  check('Mouse resting on the controls pauses autoplay', (await name(p)) === 'Tiramisú');
  await p.mouse.move(2, 2); // se aparta el ratón; el foco sigue en la flecha
  await p.waitForTimeout(6300);
  check('Keeps advancing after clicking the arrow (focus still on it)', (await name(p)) === 'Magnolia', await name(p));
  await p.getByRole('button', { name: 'Pausar carrusel automático' }).click(); await p.mouse.move(2, 2);
  await p.waitForTimeout(5500);
  check('Pause button stops it', (await name(p)) === 'Magnolia', await name(p) + ' btn=' + await p.locator('.hero__controls .icon-btn--ghost').getAttribute('aria-label'));
  await p.getByRole('button', { name: 'Reanudar carrusel automático' }).click(); await p.mouse.move(2, 2);
  await p.waitForTimeout(4800);
  check('Resume continues', (await name(p)) === 'Pavlova', await name(p));
  await p.waitForTimeout(4600);
  check('Wraps to Chocolate', (await name(p)) === 'Chocolate');
  await p.close();
  // móvil con toque y movimiento reducido
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  p = await ctx.newPage(); await p.goto(URL); await p.waitForTimeout(300);
  check('Mobile + reduced motion: starts on Chocolate', (await name(p)) === 'Chocolate');
  await p.getByRole('button', { name: 'Cake Box siguiente' }).tap();
  await p.waitForTimeout(6300);
  check('Mobile + reduced motion: no autoplay (manual only)', (await name(p)) === 'Lemon Pie');
  await ctx.close();
  console.log(out.join('\n')); await b.close();
})();
