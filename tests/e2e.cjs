// Regresión general. Uso: node tests/e2e.cjs <dirCapturas>  (requiere vite preview en http://localhost:4173/)
const { chromium } = require('playwright');
const URL = 'http://localhost:4173/';
const results = [];
const check = (name, ok, extra='') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()) });
  p.on('pageerror', e => errors.push(e.message));
  await p.mouse.move(2, 2);
  await p.goto(URL); await p.waitForTimeout(800);
  // la reproducción automática se detiene al interactuar; aquí la pausamos antes de las pruebas
  await p.getByRole('button', { name: 'Pausar carrusel automático' }).click();
  const heroName = () => p.locator('.hero__product-name').innerText();
  const count = () => p.locator('.cart-btn__count').innerText();

  check('Demo notice visible', await p.getByText('Vista de demostración · pedidos desactivados').first().isVisible());
  const bodyText = await p.locator('body').innerText();
  check('Real prices shown as REF 40.00, no NaN/0/Gratis', bodyText.includes('REF 40.00') && !bodyText.match(/NaN|REF 0\.|Gratis/));

  // Hero: variant required → ir a Pavlova (anterior desde Lemon Pie)
  await p.getByRole('button', { name: 'Cake Box anterior' }).click();
  await p.waitForTimeout(900);
  check('Prev from Chocolate wraps to Pavlova', (await heroName()) === 'Pavlova');
  await p.locator('.hero').getByRole('button', { name: /Añadir Pavlova/ }).click();
  check('Hero add without variant shows hint, cart unchanged', (await p.getByText('Elige un sabor para añadir.').isVisible()) && (await count()) === '0');
  await p.locator('.hero .chip').nth(0).click();
  await p.locator('.hero').getByRole('button', { name: /Añadir Pavlova/ }).click();
  await p.locator('.hero').getByRole('button', { name: /Añadir Pavlova/ }).click();
  check('Same variant twice accumulates (count 2)', (await count()) === '2');
  await p.locator('.hero .chip').nth(1).click();
  await p.locator('.hero').getByRole('button', { name: /Añadir Pavlova/ }).click();
  check('Toast appears with product + flavor', (await p.locator('.toast').innerText()).includes('Pavlova · Nutella'));

  // Next / prev
  await p.getByRole('button', { name: 'Cake Box siguiente' }).click();
  await p.waitForTimeout(100);
  check('Next button changes active product immediately (wraps to Chocolate)', (await heroName()) === 'Chocolate');
  // Add during transition captures current
  await p.locator('.hero').getByRole('button', { name: /Añadir Chocolate/ }).click();
  await p.waitForTimeout(900);
  check('Add during transition adds active product (count 4)', (await count()) === '4');
  await p.getByRole('button', { name: 'Cake Box anterior' }).click();
  await p.getByRole('button', { name: 'Cake Box anterior' }).click();
  await p.waitForTimeout(950);
  check('Prev twice → Magnolia', (await heroName()) === 'Magnolia');

  // Drag on stage
  const stage = await p.locator('.hero__stage').boundingBox();
  const cy = stage.y + stage.height / 2;
  await p.mouse.move(stage.x + stage.width * 0.6, cy); await p.mouse.down();
  await p.mouse.move(stage.x + stage.width * 0.45, cy, { steps: 8 });
  await p.mouse.move(stage.x + stage.width * 0.35, cy, { steps: 8 }); await p.mouse.up();
  await p.waitForTimeout(950);
  check('Horizontal drag left → next product', (await heroName()) === 'Pavlova');
  // Pause control
  check('After manual navigation the button offers to resume', (await p.getByRole('button', { name: /^Reanudar/ }).getAttribute('aria-pressed')) === 'true');
  await p.getByRole('button', { name: /^Reanudar/ }).click();
  await p.getByRole('button', { name: /^Pausar/ }).click();
  check('Pause button toggles (aria-pressed)', (await p.getByRole('button', { name: /^Reanudar/ }).getAttribute('aria-pressed')) === 'true');

  // CTA → catalog
  await p.getByRole('link', { name: 'Elegir mi Cake Box' }).first().click();
  await p.waitForTimeout(900);
  const catTop = await p.locator('#catalogo').evaluate(e => e.getBoundingClientRect().top);
  check('Primary CTA scrolls to catalog', catTop < 200, `top=${Math.round(catTop)}`);

  // Catalog direct add (single presentation)
  await p.getByRole('button', { name: 'Añadir Tiramisú a tu selección (demostración)' }).click();
  check('Catalog direct add for single presentation (count 5)', (await count()) === '5');

  // Dialog for variants: Escape & focus return
  const chooseBtn = p.getByRole('button', { name: 'Elegir sabor' });
  await chooseBtn.click();
  const dlg = p.locator('dialog.dialog');
  check('Product dialog opens as modal', await dlg.evaluate(d => d.open && d.matches(':modal')));
  await p.getByRole('button', { name: 'Añadir a mi selección' }).click();
  check('Dialog requires variant', await p.getByText('Elige un sabor para continuar.').isVisible());
  await p.keyboard.press('Escape');
  await p.waitForTimeout(150);
  check('Escape closes dialog', !(await dlg.evaluate(d => d.open)));
  check('Focus returns to trigger', await chooseBtn.evaluate(b => b === document.activeElement));
  await chooseBtn.click();
  await p.locator('.variant-option').nth(1).click();
  await p.getByRole('button', { name: 'Aumentar cantidad de Pavlova' }).click();
  await p.getByRole('button', { name: 'Añadir a mi selección' }).click();
  check('Dialog add with qty 2 accumulates on existing B line (count 7)', (await count()) === '7');

  // Cart
  const cartBtn = p.locator('.cart-btn');
  await cartBtn.click();
  const drawer = p.locator('dialog.drawer');
  check('Cart opens as modal', await drawer.evaluate(d => d.open && d.matches(':modal')));
  const lines = await p.locator('.line').count();
  check('Lines: Pavlova·DdL, Pavlova·Nutella, Chocolate, Tiramisú → 4 lines', lines === 4, `lines=${lines}`);
  const lineB = p.locator('.line', { hasText: 'Nutella' });
  check('Line Pavlova·Nutella quantity 3', (await lineB.locator('.stepper__value').innerText()) === '3');
  check('Nutella line price = 3 × REF 45.00', (await lineB.locator('.line__price').innerText()) === 'REF 135.00');
  const sub = await p.locator('.totals dd').innerText();
  check('Subtotal = 2×40 + 3×45 + 40 + 40 = REF 295.00', sub === 'REF 295.00', sub);
  check('Delivery text shown', await drawer.getByText('Entrega y total final por confirmar.').isVisible());
  // max 10
  const inc = lineB.getByRole('button', { name: /Aumentar/ });
  for (let i = 0; i < 12; i++) { if (await inc.isEnabled()) await inc.click(); }
  check('Demo max 10 enforced', (await lineB.locator('.stepper__value').innerText()) === '10' && !(await inc.isEnabled()));
  // demo checkout
  await p.getByRole('button', { name: 'Continuar con el pedido' }).click();
  check('Demo final action explains pending channel', await drawer.getByText(/canal de pedidos aún no está configurado/).isVisible());
  check('No WhatsApp links anywhere in demo', (await p.locator('a[href*="wa.me"], a[href*="whatsapp"]').count()) === 0);
  check('Pages opened by demo checkout: none', ctx.pages().length === 1);
  // remove & decrement to zero
  await p.locator('.line', { hasText: 'Tiramisú' }).getByRole('button', { name: /Eliminar/ }).click();
  const line02 = p.locator('.line', { hasText: 'Chocolate' });
  await line02.getByRole('button', { name: /Quitar Chocolate/ }).click();
  check('Remove + decrement to zero drop lines (2 left)', (await p.locator('.line').count()) === 2);
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  check('Escape closes cart, focus returns to cart button', !(await drawer.evaluate(d => d.open)) && await cartBtn.evaluate(b => b === document.activeElement));

  // Persistence
  const before = await count();
  await p.reload(); await p.waitForTimeout(500);
  check('Selection persists after reload', (await count()) === before, `count=${before}`);
  const stored = await p.evaluate(() => localStorage.getItem('mellow.selection.v1'));
  check('Storage holds only ids/variants/qty/location', !/price|name|phone|address/i.test(stored), stored);

  // Invalid storage
  await p.evaluate(() => localStorage.setItem('mellow.selection.v1', JSON.stringify({ v: 1, lines: [{ productId: 'nope', variantId: null, quantity: 3 }, { productId: 'tiramisu', variantId: null, quantity: -4 }, { productId: 'pavlova', variantId: null, quantity: 1 }, { productId: 'magnolia', variantId: null, quantity: 2 }, 'garbage'] })));
  await p.reload(); await p.waitForTimeout(400);
  check('Invalid entries (unknown id, negative qty, Pavlova without flavor) dropped, valid kept (count 2)', (await count()) === '2');
  await p.evaluate(() => localStorage.setItem('mellow.selection.v1', '{not json'));
  await p.reload(); await p.waitForTimeout(400);
  check('Corrupt JSON does not break site', (await count()) === '0' && await p.locator('.hero__title').isVisible());
  // empty state
  await cartBtn.click();
  check('Empty cart message', await p.getByText('Tu selección está vacía.').isVisible());
  await p.getByRole('button', { name: 'Añadir un Cake Box' }).click(); await p.waitForTimeout(800);
  check('Empty-cart CTA closes and goes to catalog', !(await drawer.evaluate(d => d.open)));

  // Mobile menu
  await p.setViewportSize({ width: 390, height: 844 });
  await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300);
  await p.getByRole('button', { name: 'Menú' }).click();
  check('Mobile menu opens', await p.locator('#menu-compacto').isVisible());
  await p.keyboard.press('Escape');
  check('Mobile menu closes with Escape', !(await p.locator('#menu-compacto').isVisible()));

  // Keyboard reachability of hero controls
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.evaluate(() => { window.scrollTo(0, 0); document.activeElement && document.activeElement.blur() });
  const tabbed = [];
  for (let i = 0; i < 12; i++) { await p.keyboard.press('Tab'); tabbed.push(await p.evaluate(() => (document.activeElement.getAttribute('aria-label') || document.activeElement.textContent || '').trim().slice(0, 40))); }
  check('Keyboard reaches hero prev/next/add/CTA', ['Cake Box anterior', 'Cake Box siguiente', 'Elegir mi Cake Box', 'Añadir Chocolate'].every(t => tabbed.some(x => x.includes(t))), tabbed.join(' | '));

  await ctx.close();

  // Responsive overflow & CTA visibility
  for (const [w, h] of [[360, 640], [390, 844], [768, 1024], [1024, 768], [1440, 900], [1280, 600], [844, 390]]) {
    const pg = await b.newPage({ viewport: { width: w, height: h } });
    await pg.goto(URL); await pg.waitForTimeout(1700); // medir en reposo, tras la animación de entrada (~1,5 s)
    const ov = await pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const cta = await pg.locator('.hero a.btn--accent').boundingBox();
    const add = await pg.locator('.hero .btn--cream').boundingBox();
    const centerSlot = await pg.locator('.hero__slot[data-offset="0"]').boundingBox();
    const stg = await pg.locator('.hero__stage').boundingBox();
    const ctaVisible = cta && cta.y + cta.height <= h && add.y + add.height <= h;
    const centerInside = centerSlot.x >= -1 && centerSlot.x + centerSlot.width <= w + 1;
    check(`${w}x${h}: no horizontal overflow; CTA+Añadir in first screen; centre product complete`, ov === 0 && ctaVisible && centerInside, `overflow=${ov} ctaBottom=${Math.round(cta.y + cta.height)} centre=${Math.round(centerSlot.x)}..${Math.round(centerSlot.x + centerSlot.width)}`);
    await pg.screenshot({ path: `${process.argv[2]}/v-${w}x${h}.png` });
    await pg.close();
  }

  // Reduced motion
  const rm = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const rp = await rm.newPage();
  await rp.goto(URL); await rp.waitForTimeout(500);
  check('Reduced motion: no autoplay, so no pause button', (await rp.getByRole('button', { name: /^Pausar/ }).count()) === 0);
  const t1 = await rp.locator('.hero__float').first().evaluate(e => getComputedStyle(e).transform);
  await rp.waitForTimeout(1200);
  const t2 = await rp.locator('.hero__float').first().evaluate(e => getComputedStyle(e).transform);
  check('Reduced motion: no floating', t1 === t2, `${t1}`);
  await rp.getByRole('button', { name: 'Cake Box siguiente' }).click();
  await rp.waitForTimeout(300);
  check('Reduced motion: selection still works', (await rp.locator('.hero__product-name').innerText()) === 'Lemon Pie');
  await rm.close();

  // Motion paused off-screen / when cart open
  const mc = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const mp = await mc.newPage();
  await mp.goto(URL); await mp.waitForTimeout(600);
  const f = mp.locator('.hero__float').first();
  const a1 = await f.evaluate(e => getComputedStyle(e).transform); await mp.waitForTimeout(400);
  const a2 = await f.evaluate(e => getComputedStyle(e).transform);
  check('Ambient float running in view', a1 !== a2);
  await mp.locator('.cart-btn').click(); await mp.waitForTimeout(200);
  const b1 = await f.evaluate(e => getComputedStyle(e).transform); await mp.waitForTimeout(500);
  const b2 = await f.evaluate(e => getComputedStyle(e).transform);
  check('Float paused while cart open', b1 === b2);
  await mp.keyboard.press('Escape');
  await mp.evaluate(() => window.scrollTo(0, 3000)); await mp.waitForTimeout(400);
  const c1 = await f.evaluate(e => getComputedStyle(e).transform); await mp.waitForTimeout(500);
  const c2 = await f.evaluate(e => getComputedStyle(e).transform);
  check('Float paused when hero off-screen', c1 === c2);
  await mc.close();

  check('No console errors', errors.length === 0, errors.join(' / '));
  console.log(results.join('\n'));
  await b.close();
})().catch(e => { console.log(results.join('\n')); console.error('CRASH', e); process.exit(1); });
