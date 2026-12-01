/**
 * Capturas para revisión visual: fases de la intro 3D y cada sección de la portada, en los anchos
 * pedidos. Escribe PNG en OUT (por defecto qa-shots/capturas).
 *   BASE=http://localhost:4300/codecraft-studios/ WIDTHS=1440,390 node scripts/qa/capture.mjs
 */
import { mkdirSync } from "node:fs";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const BASE = process.env.BASE || "http://localhost:4300/codecraft-studios/";
const OUT = process.env.OUT || "qa-shots/capturas";
const widths = (process.env.WIDTHS || "320,375,390,430,768,1024,1440,1920").split(",").map(Number);
const phases = (process.env.PHASES || "0,0.1,0.3,0.5,0.6,0.8,0.95,1").split(",").map(Number);
const sections = [
  ["hero", "#inicio"],
  ["destacado", "#portafolio"],
  ["portafolio", "#catalogo"],
  ["construir", ".build"],
  ["servicios", "#servicios"],
  ["planes", "#planes"],
  ["proceso", "#proceso"],
  ["contacto", "#contacto"],
  ["formulario", "#cotizacion"],
  ["footer", ".final__foot"],
];
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const w of widths) {
  const h = w < 768 ? (w < 375 ? 640 : 844) : w < 1200 ? (w < 1000 ? 1024 : 768) : w < 1600 ? 900 : 1080;
  const mobile = w < 1024;
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  await p.goto(BASE, { waitUntil: "networkidle" });
  await p.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  // La escena 3D se carga con la primera interacción.
  await p.mouse.move(10, 10); await p.mouse.wheel(0, 1); await p.waitForTimeout(900); await p.evaluate(() => scrollTo(0, 0));
  await p.waitForSelector(".intro3d.is-ready", { timeout: 30000 }).catch(() => {});
  const total = await p.evaluate(() => { const el = document.querySelector(".intro3d"); return el && el.offsetHeight > innerHeight ? el.offsetHeight - innerHeight : 0; });
  if (total) for (const f of phases) {
    await p.evaluate((y) => scrollTo(0, y), Math.round(total * f) + (f >= 1 ? 2 : 0));
    await p.waitForTimeout(1800);
    await p.screenshot({ path: `${OUT}/w${w}-fase-${String(Math.round(f * 100)).padStart(3, "0")}.png` });
  }
  for (const [name, sel] of sections) {
    const ok = await p.evaluate((s) => { const el = document.querySelector(s); if (!el) return false; const y = el.getBoundingClientRect().top + scrollY - (s === "#inicio" ? 0 : 0); scrollTo(0, Math.max(0, y)); return true; }, sel);
    if (!ok) continue;
    await p.waitForTimeout(1600);
    await p.screenshot({ path: `${OUT}/w${w}-${name}.png` });
  }
  await ctx.close();
}
await b.close();
console.log("listo:", OUT);
