// Autoplay bloqueado hasta un gesto real: abrir la laptop (falla el play), cerrarla y tocar la página.
// Antes: el reintento arrancaba el video aunque la laptop estuviera cerrada (y el hero tapado).
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const BASE = process.argv[2] || process.env.BASE || "http://localhost:4300/codecraft-studios/";
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.addInitScript(() => {
  sessionStorage.setItem("fary-intro-seen", "1");
  const real = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { return navigator.userActivation?.isActive ? real.call(this) : Promise.reject(new DOMException("blocked", "NotAllowedError")); };
});
await p.goto(BASE, { waitUntil: "networkidle" }); await p.waitForTimeout(1500);
const total = await p.evaluate(() => document.querySelector(".intro3d").offsetHeight - innerHeight);
await p.evaluate((y) => scrollTo(0, y), Math.round(total * 0.7)); await p.waitForTimeout(800);
await p.evaluate((y) => scrollTo(0, y), Math.round(total * 0.1)); await p.waitForTimeout(800);
await p.mouse.click(30, 450); await p.waitForTimeout(800);
console.log(BASE.includes("4301") ? "antes  " : "después", "laptop cerrada + clic → video en marcha:", await p.evaluate(() => !document.querySelector(".hero-video").paused));
await p.evaluate((y) => scrollTo(0, y), Math.round(total * 0.7)); await p.waitForTimeout(800);
await p.mouse.click(30, 450); await p.waitForTimeout(800);
console.log(BASE.includes("4301") ? "antes  " : "después", "laptop abierta + clic → video en marcha:", await p.evaluate(() => !document.querySelector(".hero-video").paused));
await b.close();
