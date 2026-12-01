/**
 * Mellow · presentación de la propuesta web (Fary Labs).
 * Una sola línea de tiempo GSAP en pausa, controlada por renderFrame(frame).
 * Determinista: no usa setTimeout, red, animaciones CSS ni valores aleatorios para componer un fotograma.
 */
;(function () {
  const C = window.MELLOW_MOTION
  const CAP = window.MELLOW_CAPTURES
  const TOUR = window.MELLOW_TOUR
  const { width: W, height: H, fps: FPS, duration: DURATION } = C.stage
  const TOTAL_FRAMES = Math.round(FPS * DURATION) // 1200 (40 s × 30 fps)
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

  /**
   * Pantalla con la página real que se desplaza dentro y la cabecera real superpuesta arriba
   * (en la web es «sticky»: tras la barra de demo queda fija). El desplazamiento es la variable
   * CSS --s (px CSS de la web), que anima la línea de tiempo. La ficha real se superpone al final.
   */
  function scrollingScreen(screen, pageImg, { cssW, barH, header, dialog }) {
    const k = parseFloat(screen.style.width) / cssW // px del escenario por px CSS de la web
    screen.style.setProperty('--k', String(k))
    screen.style.setProperty('--bar', String(barH))
    screen.style.setProperty('--s', '0')
    pageImg.classList.add('tour-page')
    const head = el('img', 'tour-head', screen)
    head.src = header
    head.alt = ''
    const dlg = el('img', 'tour-dialog', screen, { opacity: 0 })
    dlg.src = dialog
    dlg.alt = ''
    return { screen, page: pageImg, head, dialog: dlg, k }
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

    /* ESCENA 6 · computadora: recorrido real de la web en escritorio (21–28 s) ---- */
    {
      const s = scene('s6')
      const panel = el('div', 'layer', s, { background: C.colors.ivory })
      const cam = el('div', 'layer', panel) // la laptop y su contenido se transforman juntos
      const D = TOUR.desktop
      // Laptop sola y grande: marco de 864 px (≈ 95 % del ancho útil de 912 px).
      const lap = laptop(cam, { x: 108, y: 560, contentW: 828, src: C.assets.captures.tourDesktop.page })
      const tour = scrollingScreen(lap.screen, lap.img, { cssW: D.w, barH: D.barH, header: C.assets.captures.tourDesktop.header, dialog: C.assets.captures.tourDesktop.dialog })
      // Toque sobre «Detalles» de Tiramisú, en coordenadas de la pantalla (dentro de la cámara).
      const tap = el('div', 'tap', cam, { left: px(lap.cx + (D.tap.x + D.tap.w / 2) * tour.k), top: px(lap.cy + (D.tap.y + D.tap.h / 2) * tour.k), opacity: 0 })
      const screenCx = lap.cx + lap.cw / 2
      const screenCy = lap.cy + lap.ch / 2
      const t = title(panel, C.text.s6.title, { top: 170 })
      T.s6 = { s, panel, cam, lap, tour, tap, screenCx, screenCy, t }
    }

    /* ESCENA 7 · celular: recorrido real de la web móvil (28–35 s) --------------- */
    {
      const s = scene('s7')
      const bg = el('div', 'layer', s, { background: C.colors.ivory, opacity: 0 })
      const M = TOUR.mobile
      // Teléfono solo y centrado: 1200 px de alto (≈ 76 % de la altura útil de 1580 px).
      const ph = phone(s, { x: 253, y: 340, screenW: 538, pad: 18, radius: 78 })
      const page = el('img', '', ph.screen)
      page.src = C.assets.captures.tourMobile.page
      page.alt = ''
      const tour = scrollingScreen(ph.screen, page, { cssW: M.w, barH: M.barH, header: C.assets.captures.tourMobile.header, dialog: C.assets.captures.tourMobile.dialog })
      const tap = el('div', 'tap', s, { left: px(ph.sx + (M.tap.x + M.tap.w / 2) * tour.k), top: px(ph.sy + (M.tap.y + M.tap.h / 2) * tour.k), opacity: 0 })
      T.s7 = { s, bg, ph, tour, tap }
    }

    /* ESCENA 8 · cierre (el mismo de la versión aprobada, ahora a 35–40 s) --------- */
    {
      const s = scene('s8')
      const p7 = T.s7.ph
      const cx = p7.sx + p7.sw / 2
      const cy = p7.sy + p7.sh / 2
      const wipe = el('div', 'wipe', s, { width: px(3300), height: px(3300), left: px(cx - 1650), top: px(cy - 1650), background: C.colors.ivory })
      const arc = el('div', 'disc', s, { width: px(1500), height: px(1500), left: px(-210), top: px(1380) })
      const mark = el('div', 'wordmark', s, { top: px(560) })
      mark.textContent = C.text.s8.wordmark
      const t = title(s, C.text.s8.title, { top: 660, size: 110 })
      const sb = sub(s, C.text.s8.sub, { top: 0 })
      T.s8 = { s, wipe, arc, mark, t, sb }
    }
  }

  /* ------------------------------------------------------------------ maquetación tipográfica */
  function layoutType() {
    ;[T.s1.t, T.s2.t, T.s3.t, ...T.s4.steps, T.s5.t, T.s6.t, T.s8.t].forEach(fitTitle)
    // Secundarios bajo su titular.
    const below = (t, gap) => t.node.offsetTop + t.node.offsetHeight + gap
    T.s1.sb.node.style.top = px(below(T.s1.t, 34))
    T.s8.sb.node.style.top = px(below(T.s8.t, 34))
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
    const allInners = [T.s1.t, T.s2.t, T.s3.t, ...T.s4.steps, T.s5.t, T.s6.t, T.s8.t].flatMap((t) => t.inners)
    gsap.set([...allInners, ...T.s1.sb.inners, ...T.s4.sb.inners, ...T.s8.sb.inners], { yPercent: 115 })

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

    /* ESCENA 6 · computadora · 21–28 s ---------------------------------------- */
    // Orden: se reconoce la laptop → se acerca → se recorre la página → se abre una ficha → pausa.
    const s6 = T.s6
    const D = TOUR.desktop
    windowOf(s6.s, 21.0, 28.4)
    // Entrada conservada de la versión aprobada: el panel marfil sube sobre la escena borgoña.
    tl.fromTo(s6.panel, { y: H }, { y: 0, duration: 0.6, ease: 'power3.inOut', immediateRender: false }, 21.0)
    tl.fromTo(s5.inner, { y: 0 }, { y: -420, duration: 0.6, ease: 'power3.inOut', immediateRender: false }, 21.0)
    reveal(s6.t.inners, 21.5)
    tl.fromTo(s6.lap.root, { y: 140, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, ease: 'power3.out', immediateRender: false }, 21.7)
    // Pausa para reconocer la portada (22,3–23,0); el titular se retira con su máscara.
    conceal(s6.t.inners, 22.75)
    // Acercamiento al área de pantalla: el marco y la pantalla escalan juntos.
    gsap.set(s6.cam, { transformOrigin: `${s6.screenCx}px ${s6.screenCy}px` })
    tl.fromTo(s6.cam, { scale: 1, y: 0 }, { scale: 1.25, y: 960 - s6.screenCy, duration: 0.65, ease: 'power2.inOut', immediateRender: false }, 23.0)
    // Desplazamiento real hasta el catálogo, con una pausa en su titular y otra sobre las tarjetas.
    tl.fromTo(s6.tour.screen, { '--s': 0 }, { '--s': D.stops[0], duration: 0.9, ease: 'power2.inOut', immediateRender: false }, 23.7)
    tl.fromTo(s6.tour.screen, { '--s': D.stops[0] }, { '--s': D.stops[1], duration: 0.75, ease: 'power2.inOut', immediateRender: false }, 24.9)
    // Ficha real de Tiramisú: toque en «Detalles» y la ficha aparece como en la web.
    tap(s6.tap, 25.95, 26.25)
    tl.fromTo(s6.tour.dialog, { opacity: 0 }, { opacity: 1, duration: 0.28, ease: 'power1.out', immediateRender: false }, 26.25)
    // Salida: desplazamiento conectado hacia la izquierda mientras entra el teléfono.
    tl.fromTo(s6.cam, { x: 0 }, { x: -1180, duration: 0.65, ease: 'power3.inOut', immediateRender: false }, 27.7)

    /* ESCENA 7 · celular · 28–35 s ---------------------------------------------- */
    // Orden: entra el teléfono → pausa en la portada → recorrido con pausas → ficha → pausa.
    const s7 = T.s7
    const M = TOUR.mobile
    windowOf(s7.s, 27.7, 35.85)
    tl.fromTo(s7.ph.root, { x: 1180 }, { x: 0, duration: 0.65, ease: 'power3.inOut', immediateRender: false }, 27.7)
    tl.set(s7.bg, { opacity: 1 }, 28.4) // mismo marfil: sustituye al fondo de la escena anterior sin cambio visible
    // Recorrido del catálogo: titular + Chocolate → Lemon Pie → Magnolia, con pausas breves.
    tl.fromTo(s7.tour.screen, { '--s': 0 }, { '--s': M.stops[0], duration: 0.7, ease: 'power2.inOut', immediateRender: false }, 30.0)
    tl.fromTo(s7.tour.screen, { '--s': M.stops[0] }, { '--s': M.stops[1], duration: 0.65, ease: 'power2.inOut', immediateRender: false }, 31.05)
    tl.fromTo(s7.tour.screen, { '--s': M.stops[1] }, { '--s': M.stops[2], duration: 0.7, ease: 'power2.inOut', immediateRender: false }, 32.05)
    // Ficha real de Magnolia.
    tap(s7.tap, 32.95, 33.25)
    tl.fromTo(s7.tour.dialog, { opacity: 0 }, { opacity: 1, duration: 0.28, ease: 'power1.out', immediateRender: false }, 33.25)

    /* ESCENA 8 · cierre · 35–40 s (composición y animación de la versión aprobada) ---- */
    const s8 = T.s8
    windowOf(s8.s, 35.0, DURATION)
    tl.fromTo(s8.wipe, { scale: 0 }, { scale: 1, duration: 0.8, ease: 'power2.inOut', immediateRender: false }, 35.0)
    tl.fromTo(s8.arc, { y: 640 }, { y: 0, duration: 0.8, ease: 'power3.out', immediateRender: false }, 35.55)
    tl.fromTo(s8.mark, { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, ease: 'power3.out', immediateRender: false }, 35.85)
    reveal(s8.t.inners, 36.05)
    reveal(s8.sb.inners, 36.6, { dur: 0.42 })
    // Fin del movimiento (≤ 37,3 s). De 38 a 40 s el encuadre queda completamente quieto.
    tl.set({}, {}, DURATION)
    // Estado inicial de los elementos que entran con fromTo.
    gsap.set([s2.lap.root], { y: 760, opacity: 0 })
    gsap.set([s4.ph.root], { y: 1000 })
    gsap.set([s5.wipe, s8.wipe], { scale: 0 })
    gsap.set([s5.disc], { y: 760 })
    gsap.set([s5.mag.wrap], { opacity: 0, y: 110 })
    gsap.set([s5.ring], { opacity: 0 })
    gsap.set([s6.panel], { y: H })
    gsap.set([s6.lap.root, s8.mark], { opacity: 0 })
    gsap.set([s7.ph.root], { x: 1180 })
    gsap.set([s1.arc, s8.arc], { y: 640 })
    gsap.set([s4.taps, s6.tap, s7.tap], { opacity: 0 })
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
  const RENDER_MODE = new URLSearchParams(location.search).has('render')
  function renderFrame(frame) {
    const fr = Math.max(0, Math.min(TOTAL_FRAMES - 1, Math.round(frame)))
    tl.seek(fr / FPS, false)
    if (RENDER_MODE) {
      // Exportación: se reconstruyen las capas del escenario en cada fotograma para que Chromium
      // no reutilice la rasterización (escala, teselas) del fotograma anterior. Así el resultado
      // depende solo del número de fotograma, no del camino por el que se llegó a él.
      stage.style.display = 'none'
      void stage.offsetHeight
      stage.style.display = ''
      void stage.offsetHeight
    }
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
