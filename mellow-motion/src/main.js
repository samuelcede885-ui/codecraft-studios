/**
 * Mellow · presentación de la propuesta web (Fary Labs).
 * Una sola línea de tiempo GSAP en pausa, controlada por renderFrame(frame).
 * Determinista: no usa setTimeout, red, animaciones CSS ni valores aleatorios para componer un fotograma.
 */
;(function () {
  const C = window.MELLOW_MOTION
  const CAP = window.MELLOW_CAPTURES
  const { width: W, height: H, fps: FPS, duration: DURATION } = C.stage
  const TOTAL_FRAMES = Math.round(FPS * DURATION) // 960
  const SAFE = C.safe
  const stage = document.getElementById('stage')
  const f = (n) => n / FPS // fotogramas → segundos (para escalonados)

  /* ------------------------------------------------------------------ utilidades DOM */
  function el(tag, cls, parent, style) {
    const node = document.createElement(tag)
    if (cls) node.className = cls
    if (style) Object.assign(node.style, style)
    ;(parent || stage).appendChild(node)
    return node
  }
  const px = (n) => `${n}px`

  function scene(id) {
    const s = el('section', 'scene', stage)
    s.id = id
    s.setAttribute('aria-hidden', 'true')
    return s
  }

  /** Titular con una máscara por línea. Devuelve el bloque y los elementos que se animan. */
  function title(parent, lines, { top, dark = false, size } = {}) {
    const t = el('div', `title${dark ? ' on-dark' : ''}`, parent, { top: px(top) })
    const inners = lines.map((l) => {
      const line = el('span', 'line', t)
      const span = el('span', '', line)
      span.textContent = l
      return span
    })
    t.dataset.size = size || C.type.titleMax
    return { node: t, inners }
  }
  function sub(parent, text, { top, dark = false } = {}) {
    const s = el('div', `sub${dark ? ' on-dark' : ''}`, parent, { top: px(top) })
    const line = el('span', 'line', s)
    const span = el('span', '', line)
    span.textContent = text
    return { node: s, inners: [span] }
  }
  /** Ajusta el cuerpo para que la línea más ancha quepa entre márgenes (76–110 px). */
  function fitTitle(t) {
    const maxW = W - SAFE.x * 2
    let size = Number(t.node.dataset.size)
    t.node.style.fontSize = px(size)
    const widest = Math.max(...t.inners.map((s) => s.getBoundingClientRect().width / currentScale()))
    if (widest > maxW) size = Math.floor((size * maxW) / widest)
    size = Math.max(C.type.titleMin, Math.min(C.type.titleMax, size))
    t.node.style.fontSize = px(size)
    return size
  }
  let previewScale = 1
  const currentScale = () => previewScale

  /** Producto recortado dentro de un contenedor centrado en (cx, cy) con su sombra. */
  function product(parent, src, { cx, cy, w, nat }) {
    const h = (w * nat[1]) / nat[0]
    const wrap = el('div', 'prod', parent, { left: px(cx - w / 2), top: px(cy - h / 2), width: px(w), height: px(h) })
    const shadow = el('div', 'shadow', wrap, { left: px(w * 0.14), width: px(w * 0.72), top: px(h - 26) })
    const img = el('img', 'product', wrap, { width: px(w), height: px(h) })
    img.src = src
    img.alt = ''
    return { wrap, img, shadow, w, h }
  }

  /** Portátil sencillo: marco, pantalla con captura real recortada y base. */
  function laptop(parent, { x, y, contentW, src, ratio = 900 / 1440, pad = 18 }) {
    const contentH = contentW * ratio
    const root = el('div', 'laptop', parent, { left: '0', top: '0' })
    const frame = el('div', 'laptop__frame', root, { left: px(x), top: px(y), width: px(contentW + pad * 2), height: px(contentH + pad * 2) })
    const screen = el('div', 'laptop__screen', frame, { left: px(pad), top: px(pad), width: px(contentW), height: px(contentH) })
    const img = el('img', '', screen)
    img.src = src
    img.alt = ''
    const baseW = contentW + pad * 2 + 90
    const base = el('div', 'laptop__base', root, { left: px(x + (contentW + pad * 2) / 2 - baseW / 2), top: px(y + contentH + pad * 2), width: px(baseW), height: px(30) })
    el('div', 'laptop__notch', base)
    return { root, frame, screen, img, cx: x + pad, cy: y + pad, cw: contentW, ch: contentH }
  }

  /** Teléfono sencillo con pantalla recortada (proporción real 390 × 844). */
  function phone(parent, { x, y, screenW, pad = 18, radius = 70 }) {
    const screenH = (screenW * 844) / 390
    const root = el('div', 'phone', parent, { left: px(x), top: px(y), width: px(screenW + pad * 2), height: px(screenH + pad * 2), borderRadius: px(radius) })
    const screen = el('div', 'phone__screen', root, { left: px(pad), top: px(pad), width: px(screenW), height: px(screenH), borderRadius: px(radius - pad) })
    return { root, screen, sx: x + pad, sy: y + pad, sw: screenW, sh: screenH, k: screenW / 390 }
  }

  /* ------------------------------------------------------------------ recursos y medidas */
  const P = C.assets.products
  const NAT = {
    lemon: [1044, 552],
    tiramisu: [1000, 519],
    chocolate: [1012, 560],
    magnolia: [1011, 555],
    pavlova: [992, 562],
  }
  const PRODUCT_W = 860 // ancho del protagonista en las escenas de producto
  const PRODUCT_CY = 1040

  /* ------------------------------------------------------------------ construcción */
  const T = {} // referencias a los elementos de cada escena

  function build() {
    stage.style.background = C.colors.ivory

    /* ESCENA 1 · presentación ------------------------------------------------ */
    {
      const s = scene('s1')
      const arc = el('div', 'disc', s, { width: px(1500), height: px(1500), left: px(-210), top: px(1380) })
      const t = title(s, C.text.s1.title, { top: 600, size: 110 })
      const sb = sub(s, C.text.s1.sub, { top: 0 })
      T.s1 = { s, arc, t, sb }
    }

    /* ESCENA 2 · revelación de la web y acercamiento ----------------------- */
    {
      const s = scene('s2')
      const cam = el('div', 'layer', s) // «cámara»: se escala para el acercamiento
      const lap = laptop(cam, { x: 84, y: 640, contentW: 876, src: C.assets.captures.desktopHero })
      // Posición del Chocolate de la captura dentro del escenario (para el acercamiento continuo).
      const k = lap.cw / CAP.desktopHero.w
      const cake = CAP.desktopHero.cake
      const Px = lap.cx + (cake.x + cake.w / 2) * k
      const Py = lap.cy + (cake.y + cake.h / 2) * k
      const cakeW = cake.w * k
      const veil = el('div', 'layer', cam, { inset: '-3000px', background: C.colors.ivory, opacity: 0 })
      const choco = product(cam, P.chocolate, { cx: Px, cy: Py, w: cakeW, nat: NAT.chocolate })
      choco.shadow.style.display = 'none'
      const zoom = PRODUCT_W / cakeW
      const t = title(s, C.text.s2.title, { top: 170 })
      T.s2 = { s, cam, lap, veil, choco, Px, Py, zoom, t }
    }

    /* ESCENA 3 · producto protagonista ------------------------------------ */
    {
      const s = scene('s3')
      el('div', 'layer', s, { background: C.colors.ivory })
      const items = ['chocolate', 'lemon', 'pavlova'].map((key) => product(s, P[key], { cx: W / 2, cy: PRODUCT_CY, w: PRODUCT_W, nat: NAT[key] }))
      const t = title(s, C.text.s3.title, { top: 170 })
      T.s3 = { s, items, t }
    }

    /* ESCENA 4 · recorrido Elige → Añade → Revisa ------------------------- */
    {
      const s = scene('s4')
      el('div', 'layer', s, { background: C.colors.ivory })
      const ph = phone(s, { x: 272, y: 430, screenW: 500 })
      const shots = C.assets.captures.flow.map((src) => {
        const img = el('img', '', ph.screen)
        img.src = src
        img.alt = ''
        return img
      })
      // Pavlova viaja desde la escena anterior hasta su foto dentro de la ficha.
      const pav = product(s, P.pavlova, { cx: W / 2, cy: PRODUCT_CY, w: PRODUCT_W, nat: NAT.pavlova })
      const media = CAP.flowA0.media
      const target = { cx: ph.sx + (media.x + media.w / 2) * ph.k, cy: ph.sy + (media.y + media.h / 2) * ph.k, w: media.w * ph.k }
      const tapAt = (b) => ({ x: ph.sx + (b.x + b.w / 2) * ph.k, y: ph.sy + (b.y + b.h / 2) * ph.k })
      const taps = [tapAt(CAP.flowA0.radio), tapAt(CAP.flowA.add), tapAt(CAP.flowB.cart)].map((p) =>
        el('div', 'tap', s, { left: px(p.x), top: px(p.y), opacity: 0 }),
      )
      const steps = C.text.s4.steps.map((word) => title(s, [word], { top: 150, size: 110 }))
      const sb = sub(s, C.text.s4.sub, { top: 300 })
      T.s4 = { s, ph, shots, pav, target, taps, steps, sb }
    }

    /* ESCENA 5 · identidad -------------------------------------------------- */
    {
      const s = scene('s5')
      const wipe = el('div', 'wipe', s, { width: px(4000), height: px(4000), left: px(540 - 2000), top: px(1920 - 2000), background: C.colors.burgundy })
      const inner = el('div', 'layer', s)
      const ring = el('div', 'ring', inner, { width: px(1640), height: px(1640), left: px(540 - 820), top: px(1190) })
      const disc = el('div', 'disc disc--cream', inner, { width: px(1500), height: px(1500), left: px(-210), top: px(1260) })
      const mag = product(inner, P.magnolia, { cx: W / 2, cy: 1150, w: 820, nat: NAT.magnolia })
      const t = title(inner, C.text.s5.title, { top: 170, dark: true })
      T.s5 = { s, wipe, inner, ring, disc, mag, t }
    }

    /* ESCENA 6 · escritorio y móvil ---------------------------------------- */
    {
      const s = scene('s6')
      const panel = el('div', 'layer', s, { background: C.colors.ivory })
      const lap = laptop(panel, { x: 84, y: 470, contentW: 760, src: C.assets.captures.desktopHero2 })
      const ph = phone(panel, { x: 668, y: 990, screenW: 300, pad: 14, radius: 50 })
      const strip = el('img', '', ph.screen)
      strip.src = C.assets.captures.mobilePage
      strip.alt = ''
      const scrollTo = -(CAP.mobilePage.catalogTop - 16) * ph.k
      const t = title(panel, C.text.s6.title, { top: 170 })
      T.s6 = { s, panel, lap, ph, strip, scrollTo, t }
    }

    /* ESCENA 7 · cierre ------------------------------------------------------ */
    {
      const s = scene('s7')
      const p6 = T.s6.ph
      const cx = p6.sx + p6.sw / 2
      const cy = p6.sy + p6.sh / 2
      const wipe = el('div', 'wipe', s, { width: px(3300), height: px(3300), left: px(cx - 1650), top: px(cy - 1650), background: C.colors.ivory })
      const arc = el('div', 'disc', s, { width: px(1500), height: px(1500), left: px(-210), top: px(1380) })
      const mark = el('div', 'wordmark', s, { top: px(560) })
      mark.textContent = C.text.s7.wordmark
      const t = title(s, C.text.s7.title, { top: 660, size: 110 })
      const sb = sub(s, C.text.s7.sub, { top: 0 })
      T.s7 = { s, wipe, arc, mark, t, sb }
    }
  }

  /* ------------------------------------------------------------------ maquetación tipográfica */
  function layoutType() {
    ;[T.s1.t, T.s2.t, T.s3.t, ...T.s4.steps, T.s5.t, T.s6.t, T.s7.t].forEach(fitTitle)
    // Secundarios bajo su titular.
    const below = (t, gap) => t.node.offsetTop + t.node.offsetHeight + gap
    T.s1.sb.node.style.top = px(below(T.s1.t, 34))
    T.s7.sb.node.style.top = px(below(T.s7.t, 34))
    T.s4.sb.node.style.top = px(below(T.s4.steps[0], 8))
  }

  /* ------------------------------------------------------------------ línea de tiempo */
  let tl

  function reveal(inners, at, { dur = 0.45, stagger = f(4) } = {}) {
    tl.fromTo(inners, { yPercent: 115 }, { yPercent: 0, duration: dur, ease: 'power3.out', stagger, immediateRender: false }, at)
  }
  function conceal(inners, at, { dur = 0.32, stagger = f(3) } = {}) {
    tl.fromTo(inners, { yPercent: 0 }, { yPercent: -115, duration: dur, ease: 'power2.in', stagger, immediateRender: false }, at)
  }
  function windowOf(s, from, to) {
    tl.set(s, { visibility: 'visible' }, from)
    if (to < DURATION) tl.set(s, { visibility: 'hidden' }, to)
  }
  function tap(node, at, swapAt) {
    tl.fromTo(node, { opacity: 0, scale: 1.35 }, { opacity: 1, scale: 1, duration: 0.18, ease: 'power2.out', immediateRender: false }, at)
      .to(node, { scale: 0.82, duration: 0.1, ease: 'power1.inOut' }, swapAt - 0.08)
      .to(node, { opacity: 0, scale: 1.15, duration: 0.28, ease: 'power1.out' }, swapAt + 0.04)
  }

  function buildTimeline() {
    tl = gsap.timeline({ paused: true, defaults: { ease: 'power3.out' } })
    // Estado inicial explícito de todo lo que se anima (para que cualquier fotograma sea reproducible).
    const allInners = [T.s1.t, T.s2.t, T.s3.t, ...T.s4.steps, T.s5.t, T.s6.t, T.s7.t].flatMap((t) => t.inners)
    gsap.set([...allInners, ...T.s1.sb.inners, ...T.s4.sb.inners, ...T.s7.sb.inners], { yPercent: 115 })

    /* ESCENA 1 · 0–3 s ------------------------------------------------------ */
    const s1 = T.s1
    windowOf(s1.s, 0, 3.1)
    tl.fromTo(s1.arc, { y: 640 }, { y: 0, duration: 0.95, ease: 'power3.out', immediateRender: false }, 0.12)
    reveal(s1.t.inners, 0.3)
    reveal(s1.sb.inners, 1.05, { dur: 0.4 })
    conceal([...s1.t.inners, ...s1.sb.inners], 2.62)
    tl.to(s1.arc, { y: 640, duration: 0.42, ease: 'power2.in' }, 2.66)

    /* ESCENA 2 · 3–8 s ------------------------------------------------------ */
    const s2 = T.s2
    windowOf(s2.s, 2.95, 8.0)
    gsap.set(s2.cam, { transformOrigin: `${s2.Px}px ${s2.Py}px` })
    tl.fromTo(s2.lap.root, { y: 760, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, ease: 'power3.out', immediateRender: false }, 3.0)
    reveal(s2.t.inners, 3.3)
    conceal(s2.t.inners, 5.5)
    // Acercamiento continuo hacia el Chocolate de la pantalla.
    tl.fromTo(
      s2.cam,
      { scale: 1, x: 0, y: 0 },
      { scale: s2.zoom, x: W / 2 - s2.Px, y: PRODUCT_CY - s2.Py, duration: 2.4, ease: 'power2.inOut', immediateRender: false },
      5.6,
    )
    // El recorte idéntico sustituye a la foto de la pantalla y el resto se funde a marfil.
    tl.fromTo(s2.choco.wrap, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'none', immediateRender: false }, 6.4)
    tl.fromTo(s2.veil, { opacity: 0 }, { opacity: 1, duration: 0.55, ease: 'power1.inOut', immediateRender: false }, 7.45)

    /* ESCENA 3 · 8–12 s ----------------------------------------------------- */
    const s3 = T.s3
    windowOf(s3.s, 8.0, 12.0)
    const [choc, lemon, pav] = s3.items
    gsap.set([lemon.wrap, pav.wrap], { opacity: 0 })
    tl.fromTo(choc.shadow, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'none', immediateRender: false }, 8.0)
    tl.fromTo(choc.wrap, { scale: 1 }, { scale: 1.025, duration: 1.25, ease: 'none', immediateRender: false }, 8.0)
    reveal(s3.t.inners, 8.15)
    const swap = (out, inn, at) => {
      tl.fromTo(out.wrap, { x: 0, opacity: 1 }, { x: -780, scale: 0.8, opacity: 0, duration: 0.6, ease: 'power2.inOut', immediateRender: false }, at)
      tl.fromTo(inn.wrap, { x: 780, scale: 0.8, opacity: 0 }, { x: 0, scale: 1, opacity: 1, duration: 0.6, ease: 'power2.inOut', immediateRender: false }, at)
    }
    swap(choc, lemon, 9.25)
    tl.to(lemon.wrap, { scale: 1.02, duration: 0.7, ease: 'none' }, 9.85)
    swap(lemon, pav, 10.55)
    conceal(s3.t.inners, 11.6)

    /* ESCENA 4 · 12–17 s ---------------------------------------------------- */
    const s4 = T.s4
    windowOf(s4.s, 12.0, 17.7)
    const p = s4.pav
    gsap.set(s4.shots.slice(1), { opacity: 0 })
    tl.fromTo(s4.ph.root, { y: 1000 }, { y: 0, duration: 0.65, ease: 'power3.out', immediateRender: false }, 12.0)
    tl.fromTo(p.shadow, { opacity: 1 }, { opacity: 0, duration: 0.25, ease: 'none', immediateRender: false }, 12.0)
    tl.fromTo(
      p.wrap,
      { x: 0, y: 0, scale: 1 },
      { x: s4.target.cx - W / 2, y: s4.target.cy - PRODUCT_CY, scale: s4.target.w / PRODUCT_W, duration: 0.7, ease: 'power3.inOut', immediateRender: false },
      12.0,
    )
    tl.fromTo(p.wrap, { opacity: 1 }, { opacity: 0, duration: 0.15, ease: 'none', immediateRender: false }, 12.68)
    const [elige, anade, revisa] = s4.steps
    reveal(elige.inners, 12.35)
    reveal(s4.sb.inners, 12.55, { dur: 0.4 })
    // Elige: toque en «Dulce de leche» → la captura real con el sabor elegido.
    tap(s4.taps[0], 13.0, 13.3)
    tl.fromTo(s4.shots[1], { opacity: 0 }, { opacity: 1, duration: f(3), ease: 'none', immediateRender: false }, 13.3)
    conceal(elige.inners, 13.95)
    reveal(anade.inners, 14.12)
    // Añade: toque en «Añadir a mi selección» → aviso real de la web.
    tap(s4.taps[1], 14.25, 14.55)
    // En la web la ficha se cierra al instante: corte de 3 fotogramas, sin doble exposición.
    tl.fromTo(s4.shots[2], { opacity: 0 }, { opacity: 1, duration: f(3), ease: 'none', immediateRender: false }, 14.55)
    conceal(anade.inners, 15.15)
    reveal(revisa.inners, 15.32)
    // Revisa: toque en el carrito → resumen real del carrito.
    tap(s4.taps[2], 15.4, 15.7)
    tl.fromTo(s4.shots[3], { opacity: 0, y: 70 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out', immediateRender: false }, 15.7)

    /* ESCENA 5 · 17–21 s ---------------------------------------------------- */
    const s5 = T.s5
    windowOf(s5.s, 17.0, 21.7)
    tl.fromTo(s5.wipe, { scale: 0 }, { scale: 1, duration: 0.65, ease: 'power2.inOut', immediateRender: false }, 17.0)
    reveal(s5.t.inners, 17.55)
    tl.fromTo(s5.disc, { y: 760 }, { y: 0, duration: 0.8, ease: 'power3.out', immediateRender: false }, 17.8)
    tl.fromTo(s5.mag.wrap, { y: 110, opacity: 0 }, { y: 0, opacity: 1, duration: 0.75, ease: 'power3.out', immediateRender: false }, 18.25)
    tl.fromTo(s5.ring, { scale: 0.96, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.6, ease: 'power2.out', immediateRender: false }, 18.45)

    /* ESCENA 6 · 21–27 s ---------------------------------------------------- */
    const s6 = T.s6
    windowOf(s6.s, 21.0, 27.85)
    tl.fromTo(s6.panel, { y: H }, { y: 0, duration: 0.6, ease: 'power3.inOut', immediateRender: false }, 21.0)
    tl.fromTo(s5.inner, { y: 0 }, { y: -420, duration: 0.6, ease: 'power3.inOut', immediateRender: false }, 21.0)
    reveal(s6.t.inners, 21.5)
    tl.fromTo(s6.lap.root, { y: 140, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, ease: 'power3.out', immediateRender: false }, 21.7)
    tl.fromTo(s6.ph.root, { x: 420, opacity: 0 }, { x: 0, opacity: 1, duration: 0.65, ease: 'power3.out', immediateRender: false }, 22.35)
    tl.fromTo(s6.strip, { y: 0 }, { y: s6.scrollTo, duration: 1.8, ease: 'power2.inOut', immediateRender: false }, 23.6)

    /* ESCENA 7 · 27–32 s ---------------------------------------------------- */
    const s7 = T.s7
    windowOf(s7.s, 27.0, DURATION)
    tl.fromTo(s7.wipe, { scale: 0 }, { scale: 1, duration: 0.8, ease: 'power2.inOut', immediateRender: false }, 27.0)
    tl.fromTo(s7.arc, { y: 640 }, { y: 0, duration: 0.8, ease: 'power3.out', immediateRender: false }, 27.55)
    tl.fromTo(s7.mark, { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, ease: 'power3.out', immediateRender: false }, 27.85)
    reveal(s7.t.inners, 28.05)
    reveal(s7.sb.inners, 28.6, { dur: 0.42 })
    // Fin del movimiento (≤ 29,3 s). De 30 a 32 s el encuadre queda completamente quieto.
    tl.set({}, {}, DURATION)
    // Estado inicial de los elementos que entran con fromTo.
    gsap.set([s2.lap.root], { y: 760, opacity: 0 })
    gsap.set([s4.ph.root], { y: 1000 })
    gsap.set([s5.wipe, s7.wipe], { scale: 0 })
    gsap.set([s5.disc], { y: 760 })
    gsap.set([s5.mag.wrap], { opacity: 0, y: 110 })
    gsap.set([s5.ring], { opacity: 0 })
    gsap.set([s6.panel], { y: H })
    gsap.set([s6.lap.root, s6.ph.root, s7.mark], { opacity: 0 })
    gsap.set([s1.arc, s7.arc], { y: 640 })
    gsap.set([s4.taps], { opacity: 0 })
    gsap.set([choc.shadow], { opacity: 0 })
    gsap.set([s2.choco.wrap, s2.veil], { opacity: 0 })
  }

  /* ------------------------------------------------------------------ API pública */
  const SCENE_NAMES = Object.entries(C.scenes)
  function sceneAt(t) {
    const hit = SCENE_NAMES.find(([, [a, b]]) => t >= a && t < b)
    return hit ? hit[0].toUpperCase() : 'S7'
  }

  /** Dibuja exactamente el fotograma indicado (0–959). */
  function renderFrame(frame) {
    const fr = Math.max(0, Math.min(TOTAL_FRAMES - 1, Math.round(frame)))
    tl.seek(fr / FPS, false)
    return fr
  }

  async function waitForAssets() {
    await Promise.all([
      document.fonts.load(`700 100px ${C.fonts.display}`, 'Mellow ¿á'),
      document.fonts.load(`500 38px ${C.fonts.body}`, 'Propuesta á'),
      document.fonts.load(`700 46px ${C.fonts.body}`, 'MELLOW'),
    ])
    await document.fonts.ready
    await Promise.all([...stage.querySelectorAll('img')].map((img) => (img.decode ? img.decode().catch(() => null) : null)))
  }

  /* ------------------------------------------------------------------ previsualización */
  function setupPreview() {
    const render = new URLSearchParams(location.search).has('render')
    if (render) {
      document.body.classList.add('render')
      return
    }
    const viewport = document.getElementById('viewport')
    const fit = () => {
      previewScale = Math.min((innerWidth - 32) / W, (innerHeight - 90) / H, 1)
      viewport.style.width = px(W * previewScale)
      viewport.style.height = px(H * previewScale)
      stage.style.transform = `scale(${previewScale})`
    }
    fit()
    addEventListener('resize', fit)
  }

  function setupControls() {
    const playBtn = document.getElementById('play')
    const restart = document.getElementById('restart')
    const scrub = document.getElementById('scrub')
    const readout = document.getElementById('readout')
    const label = document.getElementById('scene-label')
    scrub.max = String(TOTAL_FRAMES - 1)
    let frame = 0
    let playing = false
    let startedAt = 0
    let startFrame = 0
    let raf = 0
    const show = (fr) => {
      frame = renderFrame(fr)
      scrub.value = String(frame)
      readout.textContent = `${(frame / FPS).toFixed(2).padStart(5, '0')} s · ${frame} / ${TOTAL_FRAMES - 1}`
      label.textContent = sceneAt(frame / FPS)
    }
    // La reproducción de la vista previa solo decide QUÉ fotograma mostrar; cada fotograma se dibuja con renderFrame.
    const loop = (now) => {
      const fr = startFrame + Math.floor(((now - startedAt) / 1000) * FPS)
      if (fr >= TOTAL_FRAMES - 1) {
        show(TOTAL_FRAMES - 1)
        stop()
        return
      }
      show(fr)
      raf = requestAnimationFrame(loop)
    }
    const play = () => {
      if (frame >= TOTAL_FRAMES - 1) frame = 0
      playing = true
      startFrame = frame
      startedAt = performance.now()
      playBtn.textContent = 'Pausar'
      raf = requestAnimationFrame(loop)
    }
    const stop = () => {
      playing = false
      cancelAnimationFrame(raf)
      playBtn.textContent = 'Reproducir'
    }
    playBtn.addEventListener('click', () => (playing ? stop() : play()))
    restart.addEventListener('click', () => {
      stop()
      show(0)
    })
    scrub.addEventListener('input', () => {
      stop()
      show(Number(scrub.value))
    })
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement && e.key !== ' ') return
      if (e.key === ' ') {
        e.preventDefault()
        playing ? stop() : play()
      } else if (e.key === 'ArrowRight') show(frame + (e.shiftKey ? 30 : 1))
      else if (e.key === 'ArrowLeft') show(frame - (e.shiftKey ? 30 : 1))
    })
    show(Number(new URLSearchParams(location.search).get('frame') || 0))
  }

  async function init() {
    setupPreview()
    build()
    await waitForAssets()
    layoutType()
    buildTimeline()
    // Recorre la línea de tiempo una vez para que cada tween registre sus valores iniciales en orden:
    // así un fotograma se dibuja igual aunque se salte directamente a él.
    tl.progress(1, true).progress(0, true)
    renderFrame(0)
    window.renderFrame = renderFrame
    window.MOTION_INFO = { fps: FPS, frames: TOTAL_FRAMES, width: W, height: H, lastMotionAt: C.lastMotionAt }
    if (!document.body.classList.contains('render')) setupControls()
    window.__motionReady = true
  }
  init()
})()
