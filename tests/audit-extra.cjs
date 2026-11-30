// Pruebas adicionales de la sección 11. Uso: node extra.cjs <url> <urlFixtureAgotado>
const { chromium } = require('playwright');
const [URL, FX] = process.argv.slice(2);
const out = []; const check = (n, ok, x = '') => out.push(`${ok ? 'PASS' : 'FAIL'}  ${n}${x ? '  — ' + x : ''}`);
(async () => {
  const b = await chromium.launch(); const errors = [];
  const page = async (url, opts = {}) => { const p = await b.newPage({ viewport: { width: 1440, height: 900 }, ...opts });
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
    await p.mouse.move(2, 2); await p.goto(url); await p.waitForTimeout(300); return p; };
  const name = (p) => p.locator('.hero__product-name').innerText();
  const count = (p) => p.locator('.cart-btn__count').innerText();

  // Pausa manual que se conserva al abrir y cerrar una ficha
  { const p = await page(URL);
    await p.getByRole('button', { name: 'Pausar carrusel automático' }).click();
    await p.getByRole('button', { name: 'Ver detalles de Tiramisú' }).click(); await p.keyboard.press('Escape');
    await p.mouse.move(2, 2); await p.locator('body').click({ position: { x: 2, y: 300 } });
    const a = await name(p); await p.waitForTimeout(6500);
    check('Manual pause survives opening/closing a dialog', (await name(p)) === a && (await p.getByRole('button', { name: 'Reanudar carrusel automático' }).count()) === 1);
    await p.getByRole('button', { name: 'Reanudar carrusel automático' }).click(); await p.mouse.move(2, 2); await p.locator('body').click({ position: { x: 2, y: 300 } });
    await p.waitForTimeout(5000);
    check('Resume continues after manual pause', (await name(p)) !== a); await p.close(); }

  // Un clic con ratón en la flecha no pausa (petición previa del cliente)
  { const p = await page(URL);
    await p.getByRole('button', { name: 'Cake Box siguiente' }).click(); await p.mouse.move(2, 2);
    const a = await name(p); await p.waitForTimeout(6400);
    check('Mouse click on arrow does not pause autoplay (continues after ~6 s)', (await name(p)) !== a, `${a} → ${await name(p)}`); await p.close(); }

  // Swipe: un solo salto; gesto cancelado limpia el estado
  { const p = await page(URL, { viewport: { width: 390, height: 844 }, hasTouch: true });
    await p.getByRole('button', { name: 'Pausar carrusel automático' }).tap();
    const s = await p.locator('.hero__stage').boundingBox(); const y = s.y + s.height * 0.55;
    const swipe = async (x0, x1, cancel = false) => p.evaluate(({ x0, x1, y, cancel }) => {
      const el = document.querySelector('.hero__stage'); const opt = (x) => ({ pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, isPrimary: true, button: 0 });
      el.dispatchEvent(new PointerEvent('pointerdown', opt(x0)));
      for (let i = 1; i <= 6; i++) el.dispatchEvent(new PointerEvent('pointermove', opt(x0 + (x1 - x0) * i / 6)));
      el.dispatchEvent(new PointerEvent(cancel ? 'pointercancel' : 'pointerup', opt(x1)));
      if (cancel) window.dispatchEvent(new PointerEvent('pointercancel', opt(x1)));
    }, { x0, x1, y, cancel });
    const a = await name(p); await swipe(300, 120); await p.waitForTimeout(900);
    check('Swipe left moves exactly one product', (await name(p)) === 'Lemon Pie' && a === 'Chocolate', `${a} → ${await name(p)}`);
    await p.getByRole('button', { name: 'Reanudar carrusel automático' }).tap();
    await swipe(300, 120, true); await p.waitForTimeout(400);
    const tx = await p.locator('.hero__track').evaluate(e => getComputedStyle(e).transform);
    const b1 = await name(p); await p.waitForTimeout(6600);
    check('Cancelled gesture: no jump, track reset, autoplay resumes', b1 === 'Lemon Pie' && (tx === 'none' || /matrix\(1, 0, 0, 1, 0, 0\)/.test(tx)) && (await name(p)) !== b1, `track=${tx} · ${b1} → ${await name(p)}`);
    await p.close(); }

  // Pulsaciones rápidas: nunca más de 10
  { const p = await page(URL);
    await p.locator('#catalogo').getByRole('button', { name: /^Añadir Chocolate/ }).evaluate(btn => { for (let i = 0; i < 15; i++) btn.click(); });
    await p.waitForTimeout(300);
    const stored = await p.evaluate(() => JSON.parse(localStorage.getItem('mellow.selection.v1')).lines);
    check('15 rapid clicks → 10 units in one line', (await count(p)) === '10' && stored.length === 1 && stored[0].quantity === 10, JSON.stringify(stored));
    check('Last toast reports the limit, not "añadido"', /máximo de 10/.test(await p.locator('.toast').innerText()));
    await p.close(); }

  // Agotados desde catálogo, hero y ficha (build de prueba: Magnolia y Pavlova·Nutella agotadas)
  { const p = await page(FX);
    await p.getByRole('button', { name: 'Pausar carrusel automático' }).click();
    const cat = p.locator('#catalogo').getByRole('button', { name: /^Añadir Magnolia/ });
    check('Catalog: sold-out product button disabled', await cat.isDisabled());
    await cat.evaluate(b => b.click()); await p.waitForTimeout(100);
    check('Catalog: forced click on disabled adds nothing', (await count(p)) === '0');
    for (let i = 0; i < 3; i++) await p.getByRole('button', { name: 'Cake Box siguiente' }).click();
    await p.waitForTimeout(900);
    const heroBtn = p.locator('.hero').getByRole('button', { name: /^Añadir Magnolia/ });
    check('Hero: sold-out product disabled with explanation', (await name(p)) === 'Magnolia' && await heroBtn.isDisabled() && /agotado/.test(await p.locator('.hero__block').innerText()));
    await p.getByRole('button', { name: 'Cake Box siguiente' }).click(); await p.waitForTimeout(900);
    await p.locator('.hero .chip', { hasText: 'Nutella' }).click();
    const pv = p.locator('.hero').getByRole('button', { name: /^Añadir Pavlova/ });
    check('Hero: Nutella (sold out) blocks add + message', await pv.isDisabled() && /Nutella está agotado/.test(await p.locator('.hero__block').innerText()));
    await p.locator('.hero .chip', { hasText: 'Dulce de leche' }).click();
    check('Hero: Dulce de leche (available) enabled', await pv.isEnabled());
    await pv.click(); check('Hero: Dulce de leche added', (await count(p)) === '1');
    await p.getByRole('button', { name: 'Ver detalles de Magnolia' }).click();
    check('Dialog: sold-out product add disabled + reason', await p.getByRole('button', { name: /^Añadir a mi selección/ }).isDisabled() && /agotado/.test(await p.locator('dialog.dialog .field-hint').innerText()));
    await p.keyboard.press('Escape');
    await p.getByRole('button', { name: 'Elegir sabor' }).click();
    check('Dialog: Nutella radio disabled and labelled Agotado', await p.locator('dialog.dialog input[value="nutella"]').isDisabled() && (await p.locator('.variant-option--disabled').innerText()).includes('Agotado'));
    await p.close(); }
  { const p = await page(URL);
    await p.getByRole('button', { name: 'Elegir sabor' }).click();
    check('Main build: Nutella still available, prices kept (40/45)', await p.locator('dialog.dialog input[value="nutella"]').isEnabled() && (await p.locator('dialog.dialog').innerText()).includes('REF 45.00') && (await p.locator('dialog.dialog').innerText()).includes('REF 40.00'));
    await p.close(); }

  // Fallo de imagen: sustituto limpio, sin bucle de reintentos
  { const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); let hits = 0;
    await p.route('**/product-03-hero.webp', r => { hits++; r.abort(); });
    await p.goto(URL); await p.waitForTimeout(1500);
    const broken = await p.locator('img.product-visual').evaluateAll(l => l.filter(i => i.complete && i.naturalWidth === 0).length);
    const ph = await p.locator('svg.product-visual--placeholder').count();
    const txt = await p.locator('body').innerText();
    check('Image failure → placeholder, no broken img, no retry loop, no filename shown', broken === 0 && ph >= 2 && hits <= 3 && !/\.webp/.test(txt), `rotas=${broken} sustitutos=${ph} peticiones=${hits}`);
    await p.close(); }

  check('No console errors (excluding the deliberately blocked image)', errors.length === 0, errors.join(' / '));
  console.log(out.join('\n')); await b.close();
})().catch(e => { console.log(out.join('\n')); console.error(e); process.exit(1); });
