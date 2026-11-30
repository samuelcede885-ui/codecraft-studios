/**
 * Captura vistas reales de la web de Mellow para la película (no modifica la web).
 * Uso: node scripts/capture-web.cjs [url]   (por defecto http://localhost:4173/)
 * Requiere la web compilada y servida (en la raíz del repo: npm run build && npx vite preview).
 * Se captura con prefers-reduced-motion para obtener estados en reposo y deterministas
 * (sin animación de entrada, sin flotación ni autoavance).
 * Salida: assets/captures/*.png y src/captures.js (cajas de los elementos para alinear la película).
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const URL = process.argv[2] || 'http://localhost:4173/';
const OUT = path.join(__dirname, '..', 'assets', 'captures');
fs.mkdirSync(OUT, { recursive: true });
const meta = {};

async function ready(p) {
  await p.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => (i.complete ? null : i.decode().catch(() => null))));
  });
  await p.waitForTimeout(400);
}
const box = (p, sel) => p.locator(sel).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });

(async () => {
  const b = await chromium.launch();

  // 1–2. Escritorio: portada con Chocolate y con Lemon Pie al frente
  {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
    const p = await c.newPage();
    await p.goto(URL); await ready(p);
    await p.screenshot({ path: path.join(OUT, 'desktop-hero.png') });
    const img = await p.locator('.hero__slot[data-offset="0"] .product-visual').first();
    const r = await box(p, '.hero__slot[data-offset="0"] .product-visual');
    const nat = await img.evaluate((e) => ({ nw: e.naturalWidth, nh: e.naturalHeight }));
    // El recorte se ajusta con object-fit: contain dentro de una caja cuadrada: zona visible real del postre.
    const visH = r.w * nat.nh / nat.nw;
    meta.desktopHero = { w: 1440, h: 900, cake: { x: r.x, y: r.y + (r.h - visH) / 2, w: r.w, h: visH }, product: await p.locator('.hero__product-name').innerText() };
    await p.getByRole('button', { name: 'Cake Box siguiente' }).click(); await p.waitForTimeout(600); await ready(p);
    await p.mouse.move(1, 1);
    await p.screenshot({ path: path.join(OUT, 'desktop-hero-2.png') });
    meta.desktopHero2 = { w: 1440, h: 900, product: await p.locator('.hero__product-name').innerText() };
    await c.close();
  }

  // 3. Móvil: página real de arriba hacia el catálogo (para el desplazamiento dentro del teléfono)
  {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: 'reduce', hasTouch: true, isMobile: true });
    const p = await c.newPage();
    await p.goto(URL); await ready(p);
    const cat = await p.locator('#catalogo').evaluate((e) => e.getBoundingClientRect().top + scrollY);
    const height = Math.round(cat + 1250);
    await p.screenshot({ path: path.join(OUT, 'mobile-page.png'), fullPage: true, clip: { x: 0, y: 0, width: 390, height } });
    meta.mobilePage = { w: 390, h: height, viewportH: 844, catalogTop: cat };
    await c.close();
  }

  // 4. Móvil: recorrido real Elige → Añade → Revisa con Pavlova · Dulce de leche
  {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: 'reduce', hasTouch: true, isMobile: true });
    const p = await c.newPage();
    await p.goto(URL); await ready(p);
    await p.getByRole('button', { name: 'Elegir sabor' }).click(); await p.waitForTimeout(300);
    // Desplaza la ficha para que se vean los sabores y el botón de añadir
    await p.locator('dialog.dialog .variant-list').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await p.waitForTimeout(200); await ready(p);
    meta.flowA0 = { radio: await box(p, 'dialog.dialog .variant-option >> nth=0'), media: await box(p, 'dialog.dialog .dialog__media .product-visual') };
    await p.screenshot({ path: path.join(OUT, 'flow-0-ficha.png') });
    await p.locator('dialog.dialog .variant-option').first().click(); await p.waitForTimeout(200);
    meta.flowA = { add: await box(p, 'dialog.dialog .btn--primary'), price: await p.locator('dialog.dialog .facts dd').first().innerText() };
    await p.screenshot({ path: path.join(OUT, 'flow-1-elige.png') });
    await p.locator('dialog.dialog .btn--primary').click(); await p.waitForTimeout(350);
    meta.flowB = { cart: await box(p, '.cart-btn'), toast: await p.locator('.toast span').innerText(), count: await p.locator('.cart-btn__count').innerText() };
    await p.screenshot({ path: path.join(OUT, 'flow-2-anade.png') });
    await p.locator('.cart-btn').click(); await p.waitForTimeout(400); await ready(p);
    meta.flowC = { line: await p.locator('.line').first().innerText(), subtotal: await p.locator('.totals dd').innerText() };
    await p.screenshot({ path: path.join(OUT, 'flow-3-revisa.png') });
    await c.close();
  }

  fs.writeFileSync(path.join(__dirname, '..', 'src', 'captures.js'),
    '// Generado por scripts/capture-web.cjs. Medidas en px CSS de cada captura (capturas a 2×).\n' +
    'window.MELLOW_CAPTURES = ' + JSON.stringify(meta, null, 2) + ';\n');
  console.log(JSON.stringify(meta, null, 2));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
