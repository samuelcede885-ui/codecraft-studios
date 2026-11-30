// Pruebas de la auditoría de bloopers (reproducción antes/después). Uso: node tests/audit-repro.cjs <url> <urlFixture> <dirCapturas>
// Reproducción de los hallazgos de la auditoría. Uso: node repro.cjs <url> <urlFixtureAgotado> <outDir>
const { chromium } = require('playwright');
const [URL, FX, OUT] = process.argv.slice(2);
const res = [];
const log = (id, reproduced, detail) => res.push(`${id}  ${reproduced ? 'BUG PRESENTE ' : 'OK           '}  ${detail}`);
(async () => {
  const b = await chromium.launch();
  const name = (p) => p.locator('.hero__product-name').innerText();
  const toast = (p) => p.locator('.toast').innerText().catch(() => '');
  const count = (p) => p.locator('.cart-btn__count').innerText();

  // 1 — proporción de la foto en la ficha
  { const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.goto(URL); await p.waitForTimeout(400);
    await p.getByRole('button', { name: 'Ver detalles de Chocolate' }).click(); await p.waitForTimeout(300);
    const r = await p.locator('dialog.dialog .product-visual').evaluate(e => ({ box: e.clientWidth / e.clientHeight, nat: e.naturalWidth / e.naturalHeight, fit: getComputedStyle(e).objectFit }));
    const distorted = r.fit !== 'contain' && Math.abs(r.box - r.nat) > 0.05;
    log('1 ficha-proporción', distorted, `caja ${r.box.toFixed(2)} vs foto ${r.nat.toFixed(2)}, object-fit=${r.fit}`);
    await p.screenshot({ path: `${OUT}/dialog-1440.png` }); await p.close(); }

  // 2 — movimiento reducido: ¿cambia solo en dos intervalos?
  { const c = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }); const p = await c.newPage();
    await p.goto(URL); await p.waitForTimeout(300); const a = await name(p);
    await p.waitForTimeout(9800); const z = await name(p);
    log('2 movimiento-reducido', a !== z, `${a} → ${z} tras ~10 s`);
    await p.getByRole('button', { name: 'Cake Box siguiente' }).click(); await p.waitForTimeout(300);
    log('2b flechas con movimiento reducido', (await name(p)) === z, `siguiente → ${await name(p)}`); await c.close(); }

  // 3a — elegir un sabor de Pavlova y esperar
  { const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.goto(URL); await p.waitForTimeout(300);
    await p.getByRole('button', { name: 'Cake Box anterior' }).click(); await p.waitForTimeout(900);
    await p.locator('.hero .chip').first().click(); const a = await name(p);
    await p.waitForTimeout(7000);
    log('3a sabor elegido', (await name(p)) !== a, `${a} → ${await name(p)} tras 7 s`); await p.close(); }
  // 3b — foco de teclado en el carrusel
  { const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.goto(URL); await p.waitForTimeout(300);
    await p.getByRole('button', { name: 'Cake Box siguiente' }).focus(); await p.keyboard.press('Enter');
    const a = await name(p); await p.waitForTimeout(7000);
    log('3b foco de teclado en flecha', (await name(p)) !== a, `${a} → ${await name(p)} tras 7 s`); await p.close(); }
  // 3c — arrastre sostenido
  { const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.goto(URL); await p.waitForTimeout(300);
    const s = await p.locator('.hero__stage').boundingBox(); const y = s.y + s.height / 2;
    const a = await name(p);
    await p.mouse.move(s.x + s.width / 2, y); await p.mouse.down(); await p.mouse.move(s.x + s.width / 2 - 40, y, { steps: 5 });
    await p.waitForTimeout(7000);
    log('3c arrastre sostenido', (await name(p)) !== a, `${a} → ${await name(p)} con el gesto mantenido 7 s`);
    await p.mouse.up(); await p.close(); }
  // 3d — puntero sobre el bloque de información
  { const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.goto(URL); await p.waitForTimeout(300);
    const s = await p.locator('.hero__product').boundingBox(); await p.mouse.move(s.x + s.width / 2, s.y + s.height / 2);
    const a = await name(p); await p.waitForTimeout(7000);
    log('3d puntero sobre el bloque', (await name(p)) !== a, `${a} → ${await name(p)}`); await p.close(); }

  // 4 — anuncio de cambio manual con autoavance activo
  { const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.goto(URL); await p.waitForTimeout(300);
    await p.getByRole('button', { name: 'Cake Box siguiente' }).click(); await p.waitForTimeout(100);
    const live = await p.locator('.hero__product [aria-live]').getAttribute('aria-live');
    log('4 anuncio manual', live === 'off', `aria-live="${live}" tras pulsar siguiente`); await p.close(); }

  // 5 — avisos del carrito: 10 + 1 y 9 + 3
  { const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.goto(URL); await p.waitForTimeout(300);
    const add = p.getByRole('button', { name: /^Añadir Tiramisú/ });
    for (let i = 0; i < 10; i++) await add.click();
    await add.click(); const t = await toast(p);
    log('5A 10 + 1', /añadido/i.test(t), `contador ${await count(p)} · aviso «${t}»`);
    const addL = p.getByRole('button', { name: /^Añadir Lemon Pie/ });
    for (let i = 0; i < 9; i++) await addL.click();
    await p.getByRole('button', { name: 'Ver detalles de Lemon Pie' }).click();
    await p.getByRole('button', { name: 'Aumentar cantidad de Lemon Pie' }).click();
    await p.getByRole('button', { name: 'Aumentar cantidad de Lemon Pie' }).click();
    await p.getByRole('button', { name: /^Añadir a mi selección/ }).click(); const t2 = await toast(p);
    log('5B 9 + 3', !/1/.test(t2) || /añadido a tu/.test(t2) && !/Solo/.test(t2), `contador ${await count(p)} · aviso «${t2}»`);
    await p.close(); }

  // 6 — variante agotada (build de prueba: solo Nutella agotada)
  { const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.goto(FX); await p.waitForTimeout(300);
    await p.getByRole('button', { name: 'Pausar carrusel automático' }).click();
    await p.getByRole('button', { name: 'Cake Box anterior' }).click(); await p.waitForTimeout(900);
    await p.locator('.hero .chip', { hasText: 'Nutella' }).click();
    const btn = p.locator('.hero').getByRole('button', { name: /^Añadir Pavlova/ });
    const enabled = await btn.isEnabled(); if (enabled) await btn.click();
    log('6 hero variante agotada', enabled, `botón ${enabled ? 'habilitado' : 'deshabilitado'} · contador ${await count(p)} · aviso «${await toast(p)}»`);
    await p.getByRole('button', { name: 'Elegir sabor' }).click();
    const radio = p.locator('dialog.dialog input[value="nutella"]');
    const rEnabled = await radio.isEnabled(); if (rEnabled) await radio.check();
    const dBtn = p.getByRole('button', { name: /^Añadir a mi selección/ }); const dEnabled = await dBtn.isEnabled();
    log('6 ficha variante agotada', rEnabled && dEnabled, `radio ${rEnabled ? 'elegible' : 'bloqueado'}, botón ${dEnabled ? 'habilitado' : 'deshabilitado'}`);
    await p.close(); }

  // 7 — fallo de carga de imagen
  { const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.route('**/product-03-hero.webp', r => r.abort());
    await p.goto(URL); await p.waitForTimeout(800);
    const imgs = await p.locator('img.product-visual').evaluateAll(list => list.filter(i => i.complete && i.naturalWidth === 0).length);
    const ph = await p.locator('[aria-label*="Chocolate"][role="img"], svg[aria-label*="no disponible"]').count();
    log('7 imagen rota', imgs > 0, `${imgs} <img> rotas visibles, ${ph} sustitutos`);
    await p.screenshot({ path: `${OUT}/img-error.png` }); await p.close(); }

  // 8 — textos internos editoriales
  { const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.goto(URL); await p.waitForTimeout(300); const t = await p.locator('body').innerText();
    const hits = ['Fotografía de textura pendiente', 'texture.webp', 'Texto editorial pendiente'].filter(x => t.includes(x));
    log('8 textos internos', hits.length > 0, hits.join(' | ') || 'ninguno'); await p.close(); }

  // 9 — idioma (en la versión de un solo archivo publicada no hay <html>; se envuelve como lo haría el visor)
  { const p = await b.newPage();
    await p.goto(URL); const lang = await p.evaluate(() => document.documentElement.lang);
    log('9 lang (build normal)', !lang, `lang="${lang}"`); await p.close(); }
  // 9b — cierre de ficha en pantalla baja
  { const p = await b.newPage({ viewport: { width: 390, height: 500 } });
    await p.goto(URL); await p.waitForTimeout(300);
    await p.getByRole('button', { name: 'Elegir sabor' }).click(); await p.waitForTimeout(300);
    await p.locator('dialog.dialog').evaluate(d => { const sc = [d, ...d.querySelectorAll('*')].find(e => e.scrollHeight > e.clientHeight + 5 && getComputedStyle(e).overflowY !== 'visible'); if (sc) sc.scrollTop = sc.scrollHeight; });
    await p.waitForTimeout(200);
    const r = await p.getByRole('button', { name: 'Cerrar ficha' }).boundingBox();
    const visible = r && r.y + r.height > 0 && r.y < 500;
    log('9b cerrar ficha al desplazar', !visible, `botón cerrar y=${r ? Math.round(r.y) : 'n/a'} en un viewport de 500 px`);
    await p.screenshot({ path: `${OUT}/dialog-low.png` }); await p.close(); }
  // 9c — «Seguir explorando»
  { const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.goto(URL); await p.waitForTimeout(300);
    await p.getByRole('button', { name: /^Añadir Tiramisú/ }).click();
    await p.locator('.cart-btn').click(); await p.getByRole('button', { name: 'Seguir explorando' }).click();
    await p.waitForTimeout(900);
    const f = await p.evaluate(() => { const a = document.activeElement; return (a.id || a.className || a.tagName) + ' top=' + Math.round(document.getElementById('catalogo').getBoundingClientRect().top); });
    log('9c seguir explorando', !f.startsWith('catalogo'), `foco en ${f}`); await p.close(); }

  console.log(res.join('\n')); await b.close();
})().catch(e => { console.log(res.join('\n')); console.error(e); process.exit(1); });
