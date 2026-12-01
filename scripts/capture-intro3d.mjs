/**
 * Regenera los pósters de la intro 3D (public/intro3d/) a partir de la web servida en local
 * (la pantalla de la laptop usa directamente el póster del video del hero):
 *   poster-closed.webp — primer fotograma (cerrada, vista cenital), mientras carga Three.js.
 *   poster-open.webp   — laptop abierta de frente: alternativa estática (menos movimiento, sin WebGL…).
 *
 *   npm run dev   # en otra terminal
 *   node scripts/capture-intro3d.mjs            # SITE_URL=http://localhost:3000/ por defecto
 *
 * Volver a correrlo si cambia el modelo (build-laptop-glb.mjs) o el póster del video del hero.
 * Requiere Playwright y ffmpeg.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const URL = process.env.SITE_URL ?? "http://localhost:3000/";
const OUT = join(process.cwd(), "public/intro3d");
const TMP = mkdtempSync(join(tmpdir(), "intro3d-"));

const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const hide = "nextjs-portal{display:none!important}";

// Pósters: fotogramas de la propia escena 3D, recortados a la laptop y su sombra.
{
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2.5 });
  await p.addInitScript(() => sessionStorage.setItem("fary-intro-seen", "1"));
  await p.goto(URL, { waitUntil: "networkidle" });
  await p.addStyleTag({ content: `${hide} .header,.intro3d__hint,.intro3d__poster{display:none!important}` });
  await p.waitForSelector(".intro3d.is-ready", { timeout: 60000 });
  const total = await p.evaluate(() => document.querySelector(".intro3d").offsetHeight - innerHeight);
  for (const [progress, name] of [[0, "closed"], [0.84, "open"]]) {
    await p.evaluate((y) => scrollTo(0, y), Math.round(total * progress));
    await p.waitForTimeout(2500);
    const file = join(TMP, `${name}.png`);
    await p.locator(".intro3d__stage").screenshot({ path: file });
    // Caja de lo que no es blanco (+ margen), medida en el navegador.
    const box = await p.evaluate(async (data) => {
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
          if (765 - px[i] - px[i + 1] - px[i + 2] > 18) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
        }
      const pad = 50;
      x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
      x1 = Math.min(c.width, x1 + pad); y1 = Math.min(c.height, y1 + pad);
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }, readFileSync(file).toString("base64"));
    console.log(name, "recorte:", box.w, "×", box.h, "px (a 2,5×)");
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", file, "-vf", `crop=${box.w}:${box.h}:${box.x}:${box.y}`, "-c:v", "libwebp", "-quality", "82", join(OUT, `poster-${name}.webp`)]);
  }
}

await browser.close();
rmSync(TMP, { recursive: true, force: true });
console.log("listo:", OUT);
