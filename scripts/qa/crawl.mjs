// Fase 1: consola, promesas rechazadas, 404, enlaces rotos y HTML (ids duplicados, anidación, accesibilidad).
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const BASE = process.env.BASE || "http://localhost:4300/codecraft-studios/";
const pages = ["", "proyectos/g-talent/", "proyectos/gaba/", "proyectos/fariseos-league/", "proyectos/gramercy/", "proyectos/asistente-de-reservas/", "proyectos/norte-estudio/", "proyectos/panel-de-metricas/", "no-existe/"];
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const out = {};
const links = new Set();
for (const path of pages) {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const r = { console: [], pageerror: [], failed: [], html: null };
  p.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/GL Driver|GPU stall/.test(m.text())) r.console.push(`${m.type()}: ${m.text()}`); });
  p.on("pageerror", (e) => r.pageerror.push(e.message));
  p.on("response", (res) => { if (res.status() >= 400) r.failed.push(`${res.status()} ${res.url()}`); });
  p.on("requestfailed", (req) => { const f = req.failure()?.errorText; if (f && !/ERR_ABORTED/.test(f)) r.failed.push(`${f} ${req.url()}`); });
  await p.goto(BASE + path, { waitUntil: "networkidle" });
  await p.waitForTimeout(3500);
  // Recorrer la página para disparar cargas diferidas.
  const h = await p.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < h; y += 700) { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(120); }
  await p.waitForTimeout(1500);
  r.html = await p.evaluate(() => {
    const issues = [];
    const ids = {};
    document.querySelectorAll("[id]").forEach((e) => (ids[e.id] = (ids[e.id] || 0) + 1));
    Object.entries(ids).filter(([, n]) => n > 1).forEach(([id, n]) => issues.push(`id duplicado: #${id} ×${n}`));
    document.querySelectorAll("a a, a button, button a, button button, a input, button input").forEach((e) => issues.push(`interactivo anidado: ${e.outerHTML.slice(0, 90)}`));
    document.querySelectorAll("img:not([alt])").forEach((e) => issues.push(`img sin alt: ${e.src.slice(-60)}`));
    document.querySelectorAll("button, a[href]").forEach((e) => {
      const name = (e.getAttribute("aria-label") || e.textContent || e.getAttribute("title") || "").trim();
      if (!name && !e.querySelector("img[alt]:not([alt=''])") && e.getAttribute("aria-hidden") !== "true" && !e.closest("[aria-hidden=true]")) issues.push(`sin nombre accesible: ${e.outerHTML.slice(0, 100)}`);
    });
    document.querySelectorAll("[aria-controls],[aria-labelledby],[aria-describedby],label[for]").forEach((e) => {
      for (const a of ["aria-controls", "aria-labelledby", "aria-describedby", "for"]) {
        const v = e.getAttribute(a); if (!v) continue;
        v.split(/\s+/).forEach((id) => { if (!document.getElementById(id)) issues.push(`${a} apunta a id inexistente: ${id}`); });
      }
    });
    document.querySelectorAll("input, select, textarea").forEach((e) => {
      if (e.type === "hidden") return;
      const labelled = e.labels?.length || e.getAttribute("aria-label") || e.getAttribute("aria-labelledby");
      if (!labelled) issues.push(`campo sin etiqueta: ${e.outerHTML.slice(0, 90)}`);
    });
    const hs = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].filter((h) => h.offsetParent !== null || h.closest("dialog"));
    if (document.querySelectorAll("h1").length !== 1) issues.push(`h1: ${document.querySelectorAll("h1").length}`);
    if (!document.documentElement.lang) issues.push("html sin lang");
    const hrefs = [...document.querySelectorAll("a[href]")].map((a) => a.href);
    const anchors = [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute("href")).filter((h) => h.length > 1 && !document.querySelector(h));
    anchors.forEach((a) => issues.push(`ancla sin destino: ${a}`));
    return { issues, hrefs, title: document.title };
  });
  r.html.hrefs.forEach((h) => links.add(h));
  delete r.html.hrefs;
  out[path || "/"] = r;
  await p.close();
}
// Enlaces internos: que respondan 200.
const req = await b.newContext();
const broken = [];
for (const l of links) {
  const u = new URL(l);
  if (!u.href.startsWith(new URL(BASE).origin) || u.protocol.startsWith("mailto") ) continue;
  const res = await req.request.get(u.href.split("#")[0]).catch((e) => ({ status: () => e.message }));
  if (res.status() !== 200) broken.push(`${res.status()} ${u.href}`);
}
out.links = { total: links.size, external: [...links].filter((l) => !l.startsWith(new URL(BASE).origin)), broken };
console.log(JSON.stringify(out, null, 1));
await b.close();
