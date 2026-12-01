/**
 * Genera, desde la propia escena 3D, las imágenes de la laptop (con la web servida en local):
 *   public/intro3d/laptop-front.webp (+ -1600) — la laptop del hero: render de la pose final, con
 *     transparencia y sombra de contacto. src/data/heroDevice.json guarda su tamaño y dónde está la
 *     pantalla (ahí va el video). La intro 3D aterriza exactamente sobre ella.
 *   public/intro3d/poster-closed.webp / poster-closed-portrait.webp — primer fotograma de la intro
 *     (cerrada, cenital; en vertical, girada a lo largo), mientras carga Three.js.
 *     src/data/introPoster.json guarda su escala respecto a la laptop.
 *
 *   npm run dev   # en otra terminal
 *   node scripts/capture-intro3d.mjs            # SITE_URL=http://localhost:3000/ por defecto
 *
 * Volver a correrlo si cambia el modelo (build-laptop-glb.mjs), los materiales o la luz.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const URL = process.env.SITE_URL ?? "http://localhost:3000/";
const OUT = join(process.cwd(), "public/intro3d");
const TMP = mkdtempSync(join(tmpdir(), "intro3d-"));
const browser = await browserLaunch();
async function browserLaunch() {
  return chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
}
const hide = "nextjs-portal,.header,.intro3d__hint,.intro3d__loader,.intro3d__poster{display:none!important}";

/** Caja de lo visible (alfa o no blanco) de un PNG, medida en el navegador. */
async function bbox(page, file, mode) {
  return page.evaluate(
    async ({ data, mode }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0);
      const px = g.getImageData(0, 0, c.width, c.height).data;
      let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
      for (let y = 0; y < c.height; y++)
        for (let x = 0; x < c.width; x++) {
          const i = (y * c.width + x) * 4;
          const on = mode === "alpha" ? px[i + 3] > 28 : 765 - px[i] - px[i + 1] - px[i + 2] > 12;
          if (on) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
        }
      return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    },
    { data: readFileSync(file).toString("base64"), mode },
  );
}
const webp = (src, dst, extra = []) => execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", src, ...extra, "-c:v", "libwebp", "-quality", "88", dst]);

// 1) La laptop del hero: render fijo de la pose final, con transparencia.
{
  const W = 2600;
  const H = 1950;
  const p = await browser.newPage({ viewport: { width: W, height: H } });
  await p.goto(`${URL}?laptop-still&w=${W}&h=${H}`, { waitUntil: "networkidle" });
  await p.addStyleTag({ content: `${hide} html,body,.intro3d__stage{background:transparent!important}` });
  await p.waitForFunction(() => !!window.__faryStill, null, { timeout: 90000 });
  const still = await p.evaluate(() => window.__faryStill);
  const raw = join(TMP, "front.png");
  await p.locator(".intro3d__canvas").screenshot({ path: raw, omitBackground: true });
  const b = await bbox(p, raw, "alpha");
  const pad = 24;
  const box = { x: Math.max(0, b.x - pad), y: Math.max(0, b.y - pad) };
  box.w = Math.min(W - box.x, b.w + pad * 2);
  box.h = Math.min(H - box.y, b.h + pad * 2);
  const crop = ["-vf", `crop=${box.w}:${box.h}:${box.x}:${box.y}`];
  webp(raw, join(OUT, "laptop-front.webp"), crop);
  webp(raw, join(OUT, "laptop-front-1600.webp"), ["-vf", `crop=${box.w}:${box.h}:${box.x}:${box.y},scale=1600:-1:flags=lanczos`]);
  const s = still.screen;
  const device = { width: box.w, height: box.h, screen: { x: +(s.x - box.x).toFixed(1), y: +(s.y - box.y).toFixed(1), w: +s.w.toFixed(1), h: +s.h.toFixed(1) } };
  writeFileSync(join(process.cwd(), "src/data/heroDevice.json"), JSON.stringify(device, null, 2) + "\n");
  console.log("laptop del hero:", device);
  await p.close();
}

// 2) Pósters de la intro: primer fotograma, en horizontal y en vertical.
const posters = {};
for (const [name, vp, dpr, laptopWidth] of [
  ["poster-closed", { width: 1440, height: 900 }, 2, (v) => Math.min(0.52 * v.width, 0.84 * v.height)],
  ["poster-closed-portrait", { width: 390, height: 844 }, 3, (v) => 0.84 * v.width],
]) {
  const p = await browser.newPage({ viewport: vp, deviceScaleFactor: dpr, isMobile: vp.width < 600, hasTouch: vp.width < 600 });
  await p.goto(URL, { waitUntil: "networkidle" });
  await p.addStyleTag({ content: hide });
  await p.mouse.wheel(0, 1).catch(() => {});
  await p.evaluate(() => scrollTo(0, 0));
  await p.waitForSelector(".intro3d.is-ready", { timeout: 90000 });
  await p.waitForTimeout(2500);
  const raw = join(TMP, `${name}.png`);
  await p.locator(".intro3d__stage").screenshot({ path: raw });
  const b = await bbox(p, raw, "white");
  const pad = 10 * dpr;
  const imgW = vp.width * dpr;
  const imgH = vp.height * dpr;
  const box = { x: Math.max(0, b.x - pad), y: Math.max(0, b.y - pad) };
  box.w = Math.min(imgW - box.x, b.w + pad * 2);
  box.h = Math.min(imgH - box.y, b.h + pad * 2);
  webp(raw, join(OUT, `${name}.webp`), ["-vf", `crop=${box.w}:${box.h}:${box.x}:${box.y}`]);
  // Escala del póster respecto al ancho de la laptop (CSS: --poster-k).
  posters[name] = +(box.w / dpr / laptopWidth(vp)).toFixed(4);
  await p.close();
}
writeFileSync(join(process.cwd(), "src/data/introPoster.json"), JSON.stringify({ k: posters["poster-closed"], kPortrait: posters["poster-closed-portrait"] }, null, 2) + "\n");
console.log("pósters:", posters);

await browser.close();
rmSync(TMP, { recursive: true, force: true });
