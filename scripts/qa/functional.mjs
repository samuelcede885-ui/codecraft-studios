// Fase 2: pruebas funcionales sobre el build de producción.
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const BASE = process.env.BASE || "http://localhost:4300/codecraft-studios/";
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const results = [];
const errors = [];
const ok = (name, pass, info = "") => { results.push({ name, pass: !!pass, info }); console.log((pass ? "PASA " : "FALLA") + "  " + name + (pass ? "" : "  → " + info)); };
async function page(opts = {}, seen = true, wait = "networkidle") {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/GL Driver/.test(m.text())) errors.push(m.text()); });
  await p.addInitScript(() => { window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; }; });
  await p.goto(BASE, { waitUntil: wait });
  return p;
}
const settle = (p, ms = 900) => p.waitForTimeout(ms);
const topOf = (p, sel) => p.evaluate((s) => Math.round(document.querySelector(s).getBoundingClientRect().top), sel);

// 1) Sin intro de marca: lo primero es la laptop y el scroll está libre desde el inicio.
try {
  const p = await page({}, false, "domcontentloaded");
  await p.waitForTimeout(400);
  const first = await p.evaluate(() => ({ brand: !!document.querySelector(".intro"), laptop: !!document.querySelector(".intro3d__poster, .intro3d__canvas"), locked: document.documentElement.classList.contains("intro-playing") }));
  await p.mouse.move(700, 450); await p.mouse.wheel(0, 900); await p.waitForTimeout(1200);
  const y = await p.evaluate(() => scrollY);
  ok("Sin intro de marca: lo primero que se ve es la laptop", !first.brand && first.laptop && !first.locked, JSON.stringify(first));
  ok("Scroll libre desde el primer momento", y > 300, `scrollY tras rueda = ${y}`);
  await p.context().close();
} catch (e) { ok("1) Primera vista (bloque)", false, String(e.message).split("\n")[0]); }
// 2) Intro 3D: pin, video y fundido con el hero.
try {
  const p = await page();
  await p.mouse.move(10, 10); await p.mouse.wheel(0, 1); await p.waitForTimeout(900); await p.evaluate(() => scrollTo(0, 0));
  await p.waitForSelector(".intro3d.is-ready", { timeout: 30000 });
  const total = await p.evaluate(() => document.querySelector(".intro3d").offsetHeight - innerHeight);
  await p.evaluate((y) => scrollTo(0, y), Math.round(total * 0.5)); await settle(p, 2200);
  const stTop = await topOf(p, ".intro3d__stage");
  const v1 = await p.evaluate(() => { const v = document.querySelector(".hero-video"); return { paused: v.paused, t: v.currentTime }; });
  ok("Intro 3D: el escenario queda fijo (pin) a mitad del recorrido", Math.abs(stTop) <= 1, `top = ${stTop}`);
  ok("Intro 3D: el video arranca al abrirse la tapa", !v1.paused, JSON.stringify(v1));
  await p.evaluate((y) => scrollTo(0, y), total + 1); await settle(p, 3000);
  const end = await p.evaluate(() => ({ op: getComputedStyle(document.querySelector(".intro3d__stage")).opacity, heroTop: Math.round(document.getElementById("inicio").getBoundingClientRect().top), cover: window.__faryIntro3dCover, playing: !document.querySelector(".hero-video").paused }));
  ok("Intro 3D: al final se funde y deja el hero arriba con el video en marcha", end.op === "0" && Math.abs(end.heroTop) <= 2 && end.cover === false && end.playing, JSON.stringify(end));
  await p.evaluate((y) => scrollTo(0, y), Math.round(total * 0.2));
  // Con WebGL por software (CI) el primer fotograma tras volver puede tardar; se espera a que reaparezca.
  await p.waitForFunction(() => getComputedStyle(document.querySelector(".intro3d__stage")).opacity === "1", null, { timeout: 6000 }).catch(() => {});
  await settle(p, 300);
  const back = await p.evaluate(() => ({ op: getComputedStyle(document.querySelector(".intro3d__stage")).opacity, paused: document.querySelector(".hero-video").paused, t: document.querySelector(".hero-video").currentTime }));
  ok("Intro 3D: reversible (al subir reaparece, el video se pausa y vuelve a 0)", back.op === "1" && back.paused && back.t === 0, JSON.stringify(back));
  await p.context().close();
} catch (e) { ok("2) Intro 3D: pin, video y fundido con el hero. (bloque)", false, String(e.message).split("\n")[0]); for (const c of b.contexts()) await c.close().catch(() => {}); }
// 3) Menú de escritorio: cada enlace lleva a su sección.
try {
  const p = await page();
  for (const href of ["#portafolio", "#servicios", "#planes", "#proceso", "#contacto", "#inicio"]) {
    await p.click(`.header__nav a[href="${href}"]`); await settle(p, 1800);
    const t = await topOf(p, href);
    ok(`Menú: ${href} desplaza a su sección`, t > -40 && t < 140, `top = ${t}`);
  }
  await p.click(".header__cta"); await settle(p, 1800);
  ok("Header: 'Comenzar proyecto' lleva a contacto", Math.abs(await topOf(p, "#contacto")) < 140);
  await p.context().close();
} catch (e) { ok("3) Menú de escritorio: cada enlace lleva a su sección. (bloque)", false, String(e.message).split("\n")[0]); for (const c of b.contexts()) await c.close().catch(() => {}); }
// 4) Menú móvil.
try {
  const p = await page({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await p.click(".header__toggle"); await settle(p, 600);
  const open = await p.evaluate(() => ({ exp: document.querySelector(".header__toggle").getAttribute("aria-expanded"), vis: !!document.querySelector(".mobile-menu__list")?.offsetParent }));
  ok("Menú móvil: abre (aria-expanded y lista visible)", open.exp === "true" && open.vis, JSON.stringify(open));
  await p.keyboard.press("Escape"); await settle(p, 600);
  ok("Menú móvil: Escape lo cierra", (await p.evaluate(() => document.querySelector(".header__toggle").getAttribute("aria-expanded"))) === "false");
  await p.click(".header__toggle"); await settle(p, 600);
  await p.click('.mobile-menu__list a[href="#planes"]'); await settle(p, 2000);
  const t = await topOf(p, "#planes");
  ok("Menú móvil: un enlace cierra el menú y lleva a la sección", t > -40 && t < 160 && (await p.evaluate(() => document.querySelector(".header__toggle").getAttribute("aria-expanded"))) === "false", `top = ${t}`);
  await p.context().close();
} catch (e) { ok("4) Menú móvil. (bloque)", false, String(e.message).split("\n")[0]); for (const c of b.contexts()) await c.close().catch(() => {}); }
// 5) Portafolio: filtros, vista previa, tarjetas.
try {
  const p = await page();
  await p.evaluate(() => document.getElementById("catalogo").scrollIntoView()); await settle(p, 1500);
  const chips = await p.$$eval(".catalog__filters .chip", (cs) => cs.map((c) => ({ t: c.textContent.trim(), n: +c.querySelector(".chip__count").textContent })));
  for (let i = 0; i < chips.length; i++) {
    await p.locator(".catalog__filters .chip").nth(i).click(); await settle(p, 900);
    const vis = await p.$$eval(".tile", (ts) => ts.filter((t) => !t.hidden).length);
    ok(`Filtro "${chips[i].t}" muestra tantas tarjetas como su contador`, vis === chips[i].n, `visibles ${vis} / contador ${chips[i].n}`);
  }
  await p.locator(".catalog__filters .chip").first().click(); await settle(p, 800);
  const play = p.locator(".tile__play").first();
  await play.scrollIntoViewIfNeeded(); await play.click(); await settle(p, 1500);
  const pv = await p.evaluate(() => { const d = document.querySelector("dialog.pv"); const v = d?.querySelector("video"); return { open: d?.open, playing: v ? !v.paused : null }; });
  ok("Vista previa: abre el diálogo y reproduce el video", pv.open && pv.playing, JSON.stringify(pv));
  await p.keyboard.press("Escape"); await settle(p, 500);
  ok("Vista previa: Escape la cierra", !(await p.evaluate(() => document.querySelector("dialog.pv")?.open)));
  // "Quiero una página como esta" lleva la referencia al formulario.
  await p.locator(".tile__quote").first().click(); await settle(p, 2000);
  const ref = await p.evaluate(() => ({ top: Math.round(document.getElementById("cotizacion").getBoundingClientRect().top), ref: document.querySelector(".wizard__ref, .ref-card")?.textContent?.trim().slice(0, 60) }));
  ok("Tarjeta: 'Quiero una página como esta' pasa la referencia al formulario", !!ref.ref && ref.top < 900 - 150, JSON.stringify(ref));
  // "¿Qué quieres construir?" aplica el filtro.
  const row = p.locator(".build__row").nth(1);
  await row.scrollIntoViewIfNeeded(); await row.click(); await settle(p, 1800);
  const pressed = await p.$$eval(".catalog__filters .chip[aria-pressed=true]", (c) => c.map((x) => x.textContent.trim()));
  ok("'¿Qué quieres construir?' filtra el portafolio", pressed.length === 1 && !/Todos/i.test(pressed[0]), pressed.join());
  await p.context().close();
} catch (e) { ok("5) Portafolio: filtros, vista previa, tarjetas. (bloque)", false, String(e.message).split("\n")[0]); for (const c of b.contexts()) await c.close().catch(() => {}); }
// 6) Showreel "Inspírame".
try {
  const p = await page();
  await p.waitForSelector(".intro3d.is-ready", { timeout: 20000 }).catch(() => {});
  const trig = p.locator("button:has-text('Inspírame')").first();
  if (await trig.count()) {
    // Tras un salto programático, ScrollTrigger suelta el pin de la intro en el siguiente fotograma.
    await trig.scrollIntoViewIfNeeded(); await settle(p, 800); await trig.click(); await settle(p, 1500);
    const sr = await p.evaluate(() => { const d = document.querySelector("dialog.sr"); return { open: d?.open, playing: [...d.querySelectorAll("video")].some((v) => !v.paused) }; });
    ok("Showreel: abre y reproduce", sr.open && sr.playing, JSON.stringify(sr));
    await p.keyboard.press("Escape"); await settle(p, 600);
    const after = await p.evaluate(() => ({ open: document.querySelector("dialog.sr")?.open, playing: [...document.querySelectorAll("dialog.sr video")].some((v) => !v.paused) }));
    ok("Showreel: Escape cierra y detiene los videos", !after.open && !after.playing, JSON.stringify(after));
    await p.mouse.wheel(0, 500); await settle(p, 900);
    ok("Showreel: al cerrar, el scroll vuelve a funcionar", (await p.evaluate(() => scrollY)) > 0);
  } else ok("Showreel: botón 'Inspírame' presente", false);
  await p.context().close();
} catch (e) { ok("6) Showreel 'Inspírame'. (bloque)", false, String(e.message).split("\n")[0]); for (const c of b.contexts()) await c.close().catch(() => {}); }
// 7) Servicios (acordeón) y planes.
try {
  const p = await page();
  const toggles = p.locator("button:has(.service__toggle)");
  const n = await toggles.count();
  let okAcc = true;
  for (let i = 0; i < n; i++) { await toggles.nth(i).scrollIntoViewIfNeeded(); const before = await toggles.nth(i).getAttribute("aria-expanded"); await toggles.nth(i).click(); await settle(p, 600); const after = await toggles.nth(i).getAttribute("aria-expanded"); if (before === after) okAcc = false; if (after === "false") { await toggles.nth(i).click(); await settle(p, 600); if ((await toggles.nth(i).getAttribute("aria-expanded")) !== "true") okAcc = false; } }
  ok(`Servicios: los ${n} paneles abren y cierran (aria-expanded)`, n > 0 && okAcc);
  const tabs = p.locator(".plans__tab");
  const nt = await tabs.count();
  let okTabs = true; const counts = [];
  for (let i = 0; i < nt; i++) { await tabs.nth(i).scrollIntoViewIfNeeded(); await tabs.nth(i).click(); await settle(p, 500); counts.push(await p.$$eval(".plans__grid .plan", (x) => x.length)); if ((await tabs.nth(i).getAttribute("aria-selected")) !== "true") okTabs = false; }
  ok(`Planes: las ${nt} pestañas cambian el contenido`, okTabs && counts.every((c) => c > 0), counts.join(","));
  // Flechas del teclado entre pestañas (patrón de pestañas accesible).
  await tabs.first().focus(); await p.keyboard.press("ArrowRight"); await settle(p, 300);
  ok("Planes: flecha derecha mueve el foco a la siguiente pestaña", await p.evaluate(() => document.activeElement?.classList.contains("plans__tab") && document.activeElement.getAttribute("aria-selected") === "true" && document.activeElement !== document.querySelector(".plans__tab")));
  await tabs.first().click(); await settle(p, 400);
  await p.locator(".plan__cta").first().click(); await settle(p, 2000);
  const plan = await p.evaluate(() => ({ top: Math.round(document.getElementById("cotizacion").getBoundingClientRect().top), plan: document.querySelector(".wizard__plan")?.textContent?.trim().slice(0, 60) }));
  ok("Planes: 'Elegir este plan' lleva el plan al formulario (visible en pantalla)", /Plan elegido/.test(plan.plan || "") && plan.top < 900 - 150, JSON.stringify(plan));
  await p.context().close();
} catch (e) { ok("7) Servicios (acordeón) y planes. (bloque)", false, String(e.message).split("\n")[0]); for (const c of b.contexts()) await c.close().catch(() => {}); }
// 8) Formulario de cotización (captación).
try {
  const p = await page();
  await p.evaluate(() => document.getElementById("cotizacion").scrollIntoView()); await settle(p, 1000);
  await p.click(".form__footer button[type=submit]"); await settle(p, 400);
  const err = await p.evaluate(() => ({ status: document.querySelector(".form__status")?.textContent, invalid: document.querySelectorAll("[aria-invalid=true]").length, focus: document.activeElement?.getAttribute("name") }));
  ok("Formulario: valida campos obligatorios y enfoca el primero con error", err.invalid > 0 && /Revisa/.test(err.status) && err.focus === "name", JSON.stringify(err));
  await p.fill("input[name=name]", "Prueba QA"); await p.fill("input[name=email]", "correo-invalido");
  await p.click(".form__footer button[type=submit]"); await settle(p, 300);
  ok("Formulario: rechaza un correo inválido", (await p.evaluate(() => document.activeElement?.getAttribute("name"))) === "email");
  await p.fill("input[name=email]", "qa@example.com");
  await p.click(".form__footer button[type=submit]"); await settle(p, 500);
  const typeRadio = p.locator("input[name=type]").first();
  await typeRadio.check({ force: true });
  await p.click(".form__footer button[type=submit]"); await settle(p, 500);
  // Paso de referencia (opcional) → siguiente.
  for (let i = 0; i < 3 && !(await p.locator("textarea[name=message]").isVisible()); i++) { await p.click(".form__footer button[type=submit]"); await settle(p, 500); }
  await p.fill("textarea[name=message]", "Mensaje de prueba de la auditoría QA.");
  await p.click(".form__footer button[type=submit]"); await settle(p, 800);
  const sent = await p.evaluate(() => ({ status: document.querySelector(".form__status")?.textContent, opened: window.__opened }));
  const url = sent.opened[0] || "";
  ok("Formulario: al enviar abre WhatsApp con la solicitud completa", /wa\.me\/584220311117/.test(url) && /Prueba%20QA/.test(url) && /qa%40example\.com/.test(url), url.slice(0, 120));
  ok("Formulario: muestra la confirmación", /Abrimos WhatsApp/.test(sent.status || ""), sent.status);
  await p.click(".wizard__back").catch(() => {}); await settle(p, 300);
  await p.context().close();
} catch (e) { ok("8) Formulario de cotización (captación). (bloque)", false, String(e.message).split("\n")[0]); for (const c of b.contexts()) await c.close().catch(() => {}); }
// 9) Videos del portafolio destacado y fichas de proyecto.
try {
  const p = await page();
  await p.evaluate(() => document.querySelector(".featured, #portafolio").scrollIntoView()); await settle(p, 2500);
  const fv = await p.evaluate(() => [...document.querySelectorAll(".featured video, #portafolio video")].map((v) => ({ src: (v.currentSrc || "").split("/").slice(-2).join("/"), paused: v.paused, rs: v.readyState })).slice(0, 4));
  ok("Proyecto destacado: su video se reproduce al verse", fv.some((v) => !v.paused), JSON.stringify(fv));
  await p.goto(BASE + "proyectos/g-talent/", { waitUntil: "networkidle" }); await settle(p, 1500);
  const cs = await p.evaluate(() => ({ h1: document.querySelector("h1")?.textContent, videos: document.querySelectorAll("video").length, back: !!document.querySelector('a[href$="/codecraft-studios/"], a[href="/codecraft-studios/"]') }));
  ok("Ficha de proyecto: carga con título, videos y enlace de vuelta", !!cs.h1 && cs.back, JSON.stringify(cs));
  await p.goto(BASE + "proyectos/gramercy/", { waitUntil: "networkidle" }); await settle(p, 800);
  ok("Concepto: muestra la nota 'Concepto de diseño de Fary Labs. No es un trabajo de cliente.'", await p.evaluate(() => document.body.innerText.includes("Concepto de diseño de Fary Labs. No es un trabajo de cliente.")));
  await p.context().close();
} catch (e) { ok("9) Videos del portafolio destacado y fichas de proyecto. (bloque)", false, String(e.message).split("\n")[0]); for (const c of b.contexts()) await c.close().catch(() => {}); }
// 10) Enlaces de contacto del cierre.
try {
  const p = await page();
  const ch = await p.$$eval(".final__channels a", (as) => as.map((a) => a.href));
  ok("Cierre: WhatsApp y correo reales", ch.some((h) => h.includes("wa.me/584220311117")) && ch.some((h) => h.includes("mailto:farylabs.ve@gmail.com")), ch.join(" "));
  await p.context().close();
} catch (e) { ok("10) Enlaces de contacto del cierre. (bloque)", false, String(e.message).split("\n")[0]); for (const c of b.contexts()) await c.close().catch(() => {}); }

// 11) Teclado: Tab alcanza filtros y planes sin necesidad de hacer scroll antes.
try {
  const p = await page();
  await p.evaluate(() => document.querySelector(".catalog__filters .chip").focus());
  const f = await p.evaluate(() => document.activeElement?.classList.contains("chip"));
  ok("Teclado: los filtros del portafolio se pueden enfocar aunque aún no hayan aparecido", f);
  let reached = false;
  for (let i = 0; i < 400 && !reached; i++) { await p.keyboard.press("Tab"); reached = await p.evaluate(() => document.activeElement?.classList.contains("plans__tab")); }
  ok("Teclado: con Tab se llega a las pestañas de planes", reached);
  if (reached) {
    await p.keyboard.press("ArrowRight"); await settle(p, 300);
    ok("Planes: flecha derecha selecciona y enfoca la siguiente pestaña", await p.evaluate(() => document.activeElement?.id === "plan-tab-app" && document.activeElement.getAttribute("aria-selected") === "true"));
    await p.keyboard.press("End"); await settle(p, 200);
    ok("Planes: Fin va a la última pestaña", await p.evaluate(() => document.activeElement?.id === "plan-tab-packs"));
  }
  await p.context().close();
} catch (e) { ok("11) Teclado (bloque)", false, String(e.message).split("\n")[0]); }
// 12) Entrada con ancla y referencia: /?proyecto=gramercy#cotizacion.
try {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(BASE + "?proyecto=gramercy#cotizacion", { waitUntil: "networkidle" }); await settle(p, 2500);
  const r = await p.evaluate(() => ({ top: Math.round(document.getElementById("cotizacion").getBoundingClientRect().top), ref: (document.querySelector(".ref-card")?.textContent || "").slice(0, 40) }));
  ok("Enlace con ancla y referencia: abre en el formulario con Gramercy elegido", r.top > -40 && r.top < 900 - 150 && /Gramercy/.test(r.ref), JSON.stringify(r));
  await ctx.close();
} catch (e) { ok("12) Ancla (bloque)", false, String(e.message).split("\n")[0]); }
// 13) Recargar a mitad de página vuelve al inicio (sin restaurar el scroll).
try {
  const p = await page();
  await p.evaluate(() => scrollTo(0, 6000)); await settle(p, 800);
  await p.reload({ waitUntil: "networkidle" }); await settle(p, 1500);
  ok("Recarga: la página empieza arriba", (await p.evaluate(() => scrollY)) < 5, String(await p.evaluate(() => scrollY)));
  await p.context().close();
} catch (e) { ok("13) Recarga (bloque)", false, String(e.message).split("\n")[0]); }

// 14) Pérdida del contexto WebGL (móvil en segundo plano): pasa a la alternativa estática.
try {
  const p = await page();
  await p.mouse.move(10, 10); await p.mouse.wheel(0, 1); await p.waitForTimeout(900); await p.evaluate(() => scrollTo(0, 0));
  await p.waitForSelector(".intro3d.is-ready", { timeout: 30000 });
  await p.evaluate(() => { const c = document.querySelector(".intro3d__canvas"); const gl = c.getContext("webgl2") || c.getContext("webgl"); gl.getExtension("WEBGL_lose_context").loseContext(); });
  await settle(p, 1200);
  const st = await p.evaluate(() => ({ intro: !!document.querySelector(".intro3d"), heroTop: Math.round(document.getElementById("inicio").getBoundingClientRect().top), cover: window.__faryIntro3dCover }));
  ok("WebGL perdido: la intro se retira y el hero (con la misma laptop) queda primero", !st.intro && Math.abs(st.heroTop) < 5 && st.cover === false, JSON.stringify(st));
  await p.context().close();
} catch (e) { ok("14) WebGL perdido (bloque)", false, String(e.message).split("\n")[0]); }

// 15) Hero: un mensaje, pie de foto sincronizado con el video y aviso de concepto.
try {
  const p = await page({ reducedMotion: "reduce" });
  const h = await p.evaluate(() => ({ h1: document.querySelector("h1")?.textContent?.trim(), note: document.querySelector(".hero__onscreen")?.textContent, laptop: !!document.querySelector(".hero-device__img"), intro: !!document.querySelector(".intro3d") }));
  ok("Hero: titular único 'Transformamos ideas en productos digitales.'", h.h1 === "Transformamos ideas en productos digitales.", h.h1);
  ok("Hero: Bunzo Burgers etiquetado como concepto", /Bunzo Burgers/.test(h.note || "") && /concepto/i.test(h.note || ""), h.note);
  ok("Menos movimiento: sin intro 3D, la laptop del hero es lo primero", h.laptop && !h.intro, JSON.stringify(h));
  await p.evaluate(() => { const v = document.querySelector(".hero-video"); v.currentTime = 14; });
  await settle(p, 800);
  const cap = await p.evaluate(() => document.querySelector('.hero-caption__item[data-state="active"]')?.textContent?.trim());
  ok("Hero: el pie de foto sigue al tiempo del video (14 s → etapa 03)", /^03/.test(cap || ""), cap);
  await p.context().close();
} catch (e) { ok("15) Hero (bloque)", false, String(e.message).split("\n")[0]); }
// 16) Un solo video a la vez: al pasar por una tarjeta, el destacado se pausa.
try {
  const p = await page();
  await p.evaluate(() => document.getElementById("portafolio").scrollIntoView()); await settle(p, 2500);
  const featuredPlaying = await p.evaluate(() => !document.querySelector(".featured video")?.paused);
  await p.evaluate(() => document.getElementById("catalogo").scrollIntoView({ block: "start" })); await settle(p, 1200);
  const tile = p.locator(".tile__media").first();
  await tile.scrollIntoViewIfNeeded(); await settle(p, 600);
  const box = await tile.boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await settle(p, 2000);
  const n = await p.evaluate(() => [...document.querySelectorAll("video")].filter((v) => !v.paused).length);
  const label = await tile.evaluate((e) => e.querySelector(".tile__live time")?.textContent);
  ok("Portafolio: al ver un preview solo suena ese video", n === 1, `videos en marcha: ${n} (destacado antes: ${featuredPlaying})`);
  ok("Portafolio: el contador del preview muestra el tiempo restante (no 00:00)", /^00:0[1-9]|^00:1/.test(label || ""), label);
  await p.context().close();
} catch (e) { ok("16) Un solo video (bloque)", false, String(e.message).split("\n")[0]); }

console.log("errores de consola/página:", JSON.stringify([...new Set(errors)]));
await b.close();
