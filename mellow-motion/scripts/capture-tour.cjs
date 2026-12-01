/**
 * Capturas reales para los recorridos de escritorio y móvil (bloques 21–28 s y 28–35 s).
 * Uso: node scripts/capture-tour.cjs [url]   (por defecto http://localhost:4173/)
 * - Página completa hasta el catálogo (se desplaza dentro de la pantalla del dispositivo).
 * - Cabecera fija aparte: en la web es «sticky», así que se superpone arriba mientras la página se mueve.
 * - Ficha real abierta en la posición final del recorrido (Tiramisú en escritorio, Magnolia en móvil).
 * Salida: assets/captures/tour-*.png y src/tour.js (posiciones de desplazamiento y botones).
 */
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')
const URL = process.argv[2] || 'http://localhost:4173/'
const OUT = path.join(__dirname, '..', 'assets', 'captures')
const meta = {}

async function ready(p) {
  await p.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].map((i) => (i.complete ? null : i.decode().catch(() => null))))
  })
  await p.waitForTimeout(400)
}
const docTop = (p, sel) => p.locator(sel).first().evaluate((e) => e.getBoundingClientRect().top + scrollY)
const box = (p, sel) => p.locator(sel).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })

async function tour(b, { key, viewport, dsf, stops, detailsLabel, isMobile }) {
  const c = await b.newContext({ viewport, deviceScaleFactor: dsf, reducedMotion: 'reduce', hasTouch: !!isMobile, isMobile: !!isMobile })
  const p = await c.newPage()
  await p.goto(URL); await ready(p)
  const headerH = await p.locator('.site-header').evaluate((e) => e.offsetHeight)
  const barH = await p.locator('.demo-bar').evaluate((e) => e.offsetHeight)
  const s = await stops(p, headerH)
  const end = s[s.length - 1]
  const height = Math.round(end + viewport.height + 4)
  await p.screenshot({ path: path.join(OUT, `tour-${key}-page.png`), fullPage: true, clip: { x: 0, y: 0, width: viewport.width, height } })
  await p.locator('.site-header').screenshot({ path: path.join(OUT, `tour-${key}-header.png`) })
  // Ficha real en la posición final
  await p.evaluate((y) => window.scrollTo(0, y), end); await p.waitForTimeout(300); await ready(p)
  const actualEnd = await p.evaluate(() => scrollY)
  await p.screenshot({ path: path.join(OUT, `tour-${key}-at-end.png`) })
  const btn = await box(p, `button[aria-label="${detailsLabel}"]`)
  await p.getByRole('button', { name: detailsLabel }).click(); await p.waitForTimeout(400); await ready(p)
  await p.screenshot({ path: path.join(OUT, `tour-${key}-dialog.png`) })
  meta[key] = { w: viewport.width, h: viewport.height, pageH: height, headerH, barH, stops: s, end: actualEnd, tap: btn, dialogTitle: await p.locator('dialog.dialog .dialog__title').innerText() }
  await c.close()
}

;(async () => {
  const b = await chromium.launch()
  await tour(b, {
    key: 'desktop', viewport: { width: 1440, height: 900 }, dsf: 2, detailsLabel: 'Ver detalles de Tiramisú',
    // Pausa con el titular del catálogo arriba; final con la primera fila de tarjetas completa.
    stops: async (p, hh) => [Math.round((await docTop(p, '#catalogo')) - hh + 30), Math.round((await docTop(p, '.catalog__grid')) - hh - 24)],
  })
  await tour(b, {
    key: 'mobile', viewport: { width: 390, height: 844 }, dsf: 2, isMobile: true, detailsLabel: 'Ver detalles de Magnolia',
    // Pausas: titular + Chocolate, Lemon Pie y Magnolia (cada tarjeta entera bajo la cabecera).
    stops: async (p, hh) => {
      const cards = await p.locator('.product-card').evaluateAll((l) => l.map((e) => e.getBoundingClientRect().top + scrollY))
      return [Math.round((await docTop(p, '#catalogo')) - hh + 24), Math.round(cards[1] - hh - 14), Math.round(cards[3] - hh - 14)]
    },
  })
  const names = await (async () => { const c = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await c.newPage(); await p.goto(URL); const n = await p.locator('.product-card__name').allInnerTexts(); await c.close(); return n })()
  meta.mobile.cards = names
  fs.writeFileSync(path.join(__dirname, '..', 'src', 'tour.js'), '// Generado por scripts/capture-tour.cjs. Medidas en px CSS de cada vista.\nwindow.MELLOW_TOUR = ' + JSON.stringify(meta, null, 2) + ';\n')
  console.log(JSON.stringify(meta, null, 2))
  await b.close()
})().catch((e) => { console.error(e); process.exit(1) })
