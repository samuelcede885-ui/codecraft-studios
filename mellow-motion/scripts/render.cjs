/**
 * Exporta la pieza fotograma a fotograma: Chromium (Playwright) dibuja cada fotograma con
 * window.renderFrame(n) y FFmpeg lo codifica en H.264 yuv420p con faststart.
 * Uso: node scripts/render.cjs [--frames 0-959] [--out MELLOW_Presentacion_FaryLabs_1080x1920.mp4]
 *      node scripts/render.cjs --stills 0,90,240,...   (solo PNG sueltos en renders/stills/)
 */
const { chromium } = require('playwright')
const { spawn } = require('child_process')
const fs = require('fs')
const path = require('path')
const { start } = require('./serve.cjs')

const args = process.argv.slice(2)
const arg = (name, def) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : def
}
const ROOT = path.join(__dirname, '..')
const OUT_DIR = path.join(ROOT, 'renders')
fs.mkdirSync(OUT_DIR, { recursive: true })

;(async () => {
  const server = await start(4399)
  // Raster por software y repintado completo: así un fotograma sale idéntico aunque se llegue a él
  // desde otro punto de la línea de tiempo (con GPU, Chromium reutilizaba teselas de otra escala).
  const browser = await chromium.launch({ args: ['--disable-gpu', '--disable-partial-raster', '--disable-gpu-compositing'] })
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 })
  page.on('pageerror', (e) => console.error('[página]', e.message))
  await page.goto('http://localhost:4399/?render=1')
  await page.waitForFunction(() => window.__motionReady === true, null, { timeout: 60000 })
  const info = await page.evaluate(() => window.MOTION_INFO)
  const clip = { x: 0, y: 0, width: info.width, height: info.height }
  const shot = async (n) => {
    await page.evaluate((fr) => window.renderFrame(fr), n)
    return page.screenshot({ type: 'png', clip })
  }

  const stills = arg('--stills')
  if (stills) {
    const dir = path.join(OUT_DIR, 'stills')
    fs.mkdirSync(dir, { recursive: true })
    for (const n of stills.split(',').map(Number)) {
      fs.writeFileSync(path.join(dir, `frame-${String(n).padStart(3, '0')}.png`), await shot(n))
    }
    console.log(`Fotogramas guardados en ${dir}`)
  } else {
    const [a, b] = (arg('--frames', `0-${info.frames - 1}`)).split('-').map(Number)
    const out = path.join(OUT_DIR, arg('--out', 'MELLOW_Presentacion_FaryLabs_1080x1920.mp4'))
    const ff = spawn('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-f', 'image2pipe', '-framerate', String(info.fps), '-c:v', 'png', '-i', '-',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p',
      // Fotograma clave al empezar el tramo quieto: sin él, x264 sigue «refinando» los fotogramas
      // idénticos y el final decodificado varía levemente. Con él, 30–32 s salen idénticos bit a bit.
      '-force_key_frames', String(info.lastMotionAt),
      '-r', String(info.fps), '-movflags', '+faststart', out,
    ], { stdio: ['pipe', 'inherit', 'inherit'] })
    const t0 = Date.now()
    for (let n = a; n <= b; n++) {
      const buf = await shot(n)
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r))
      if (n % 60 === 0) console.log(`fotograma ${n}/${b} · ${((Date.now() - t0) / 1000).toFixed(0)} s`)
    }
    ff.stdin.end()
    await new Promise((r, j) => ff.on('close', (code) => (code === 0 ? r() : j(new Error('ffmpeg terminó con código ' + code)))))
    // Portada: el encuadre final, ya estable.
    fs.writeFileSync(path.join(OUT_DIR, 'MELLOW_Presentacion_FaryLabs_portada.png'), await shot(info.frames - 1))
    console.log(`Vídeo: ${out}`)
  }
  await browser.close()
  server.close()
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
