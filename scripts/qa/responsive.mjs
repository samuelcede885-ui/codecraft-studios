// Fase 3: desbordes, textos cortados, superposiciones, objetivos táctiles y letra mínima por ancho.
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? "playwright");
import { mkdirSync } from "node:fs";
const BASE = process.env.BASE || "http://localhost:4300/codecraft-studios/";
const widths = (process.env.WIDTHS || "320,375,390,430,768,1024,1440,1920").split(",").map(Number);
const pages = (process.env.PAGES || ",proyectos/g-talent/,proyectos/gramercy/").split(",");
const SHOTS = process.env.SHOTS || "qa-shots";
mkdirSync(SHOTS, { recursive: true });
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const report = {};
for (const w of widths) {
  const h = w < 768 ? 844 : w < 1200 ? 1024 : w < 1600 ? 900 : 1080;
  const mobile = w < 1024;
  for (const path of pages) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, reducedMotion: "reduce" });
    const p = await ctx.newPage();
    await p.addInitScript(() => sessionStorage.setItem("fary-intro-seen", "1"));
    await p.goto(BASE + path, { waitUntil: "networkidle" });
    await p.waitForTimeout(1500);
    // Con movimiento reducido no hay pin ni apariciones: el layout final, sin animaciones de por medio.
    const res = await p.evaluate(async () => {
      const W = innerWidth;
      const out = { overflowX: document.documentElement.scrollWidth - W, wide: [], clipped: [], covered: [], small: [], tinyText: [] };
      const visible = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && Number(s.opacity) > 0.05 && !e.closest("[hidden],dialog:not([open]),[aria-hidden=true]"); };
      const clipsX = (e) => { for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { const o = getComputedStyle(a); if (/(hidden|clip|auto|scroll)/.test(o.overflowX)) return true; } return false; };
      const desc = (e) => `${e.tagName.toLowerCase()}${e.id ? "#" + e.id : ""}.${[...e.classList].slice(0, 2).join(".")}`;
      for (const e of document.querySelectorAll("body *")) {
        if (!visible(e)) continue;
        const r = e.getBoundingClientRect();
        if ((r.right > W + 1 || r.left < -1) && !clipsX(e) && getComputedStyle(e).position !== "fixed") out.wide.push(`${desc(e)} [${Math.round(r.left)}→${Math.round(r.right)}]`);
        const s = getComputedStyle(e);
        if (e.children.length === 0 && e.textContent.trim() && (e.scrollWidth > e.clientWidth + 1) && /(hidden|clip)/.test(s.overflowX) && s.textOverflow !== "ellipsis") out.clipped.push(`${desc(e)} "${e.textContent.trim().slice(0, 30)}"`);
        if (e.children.length === 0 && e.textContent.trim().length > 2 && parseFloat(s.fontSize) < 11) out.tinyText.push(`${desc(e)} ${s.fontSize} "${e.textContent.trim().slice(0, 20)}"`);
      }
      const inter = [...document.querySelectorAll("a[href], button, input, select, textarea, [role=tab]")].filter(visible);
      for (const e of inter) {
        e.scrollIntoView({ block: "center", behavior: "instant" });
        await new Promise((r) => requestAnimationFrame(r));
        const r = e.getBoundingClientRect();
        if (r.width < 24 || r.height < 24) { if (!(e.tagName === "A" && getComputedStyle(e).display === "inline" )) out.small.push(`${desc(e)} ${Math.round(r.width)}×${Math.round(r.height)} "${(e.getAttribute("aria-label") || e.textContent).trim().slice(0, 25)}"`); }
        const x = Math.min(W - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
        const top = document.elementFromPoint(x, y);
        if (top && top !== e && !e.contains(top) && !top.contains(e) && !(top.closest("label") && top.closest("label").contains(e))) out.covered.push(`${desc(e)} "${(e.getAttribute("aria-label") || e.textContent).trim().slice(0, 25)}" tapado por ${desc(top)}`);
      }
      scrollTo(0, 0);
      return out;
    });
    report[`${w} ${path || "/"}`] = res;
    if (!path) {
      // Capturas de la portada a distintas alturas para revisión visual.
      const H = await p.evaluate(() => document.documentElement.scrollHeight);
      const n = Math.min(6, Math.ceil(H / h));
      for (let i = 0; i < n; i++) { await p.evaluate((y) => scrollTo(0, y), Math.round((H - h) * (i / Math.max(1, n - 1)))); await p.waitForTimeout(300); await p.screenshot({ path: `${SHOTS}/w${w}-${i}.png` }); }
    }
    await ctx.close();
  }
}
console.log(JSON.stringify(report, null, 1));
await b.close();
