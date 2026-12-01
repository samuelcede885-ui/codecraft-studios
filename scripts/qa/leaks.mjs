// Fugas y eventos duplicados: listeners de window/document y ScrollTriggers antes y después de
// repetir interacciones (intro 3D ida y vuelta, menú móvil, diálogo de vista previa, redimensionar).
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const BASE = process.env.BASE || "http://localhost:3000/";
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
const logs = [];
p.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/GL Driver|GPU stall|Download the React DevTools|\[HMR\]|\[Fast Refresh\]/.test(m.text())) logs.push(`${m.type()}: ${m.text().slice(0, 300)}`); });
p.on("pageerror", (e) => logs.push(`pageerror: ${e.message}`));
await p.goto(BASE, { waitUntil: "networkidle" });
await p.waitForTimeout(4500);
const cdp = await ctx.newCDPSession(p);
async function count() {
  const res = {};
  for (const expr of ["window", "document"]) {
    const { result } = await cdp.send("Runtime.evaluate", { expression: expr });
    const { listeners } = await cdp.send("DOMDebugger.getEventListeners", { objectId: result.objectId });
    const by = {};
    listeners.forEach((l) => (by[l.type] = (by[l.type] || 0) + 1));
    res[expr] = by;
  }
  res.heapMB = +((await cdp.send("Runtime.getHeapUsage")).usedSize / 1048576).toFixed(1);
  res.canvases = await p.evaluate(() => document.querySelectorAll("canvas").length);
  return res;
}
const before = await count();
const total = await p.evaluate(() => document.querySelector(".intro3d").offsetHeight - innerHeight);
for (let k = 0; k < 3; k++) {
  for (const f of [0.3, 0.6, 0.9, 1.05, 2, 0.5, 0]) { await p.evaluate((y) => scrollTo(0, y), Math.round(total * f)); await p.waitForTimeout(350); }
  await p.setViewportSize({ width: 1024 + k * 100, height: 800 }); await p.waitForTimeout(400);
}
await p.setViewportSize({ width: 1440, height: 900 });
// Vista previa de un proyecto (diálogo) abrir/cerrar varias veces.
for (let k = 0; k < 3; k++) {
  const btn = p.locator("[data-preview], .project-card button, .pcard__media button").first();
  if (await btn.count()) { await btn.scrollIntoViewIfNeeded(); await btn.click().catch(() => {}); await p.waitForTimeout(600); await p.keyboard.press("Escape"); await p.waitForTimeout(400); }
}
await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(800);
await cdp.send("HeapProfiler.collectGarbage");
const after = await count();
console.log(JSON.stringify({ before, after, logs }, null, 1));
await b.close();
