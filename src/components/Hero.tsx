import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import {
  addAriaLabel,
  addButtonText,
  addBlockMessage,
  addBlockReason,
  availabilityLabel,
  config,
  effectivePriceMinor,
  formatMinor,
  productAvailability,
  productPriceLabel,
  productTag,
  resolveAsset,
  variantChoiceNoun,
  variantGroupLabel,
  type Product,
} from '../lib/catalog'
import { useMediaQuery, usePrefersReducedMotion } from '../lib/hooks'
import { ProductVisual } from './ProductVisual'
import type { AddHandler } from '../App'

interface Props {
  products: Product[]
  /** Pausa externa: carrito o ficha abiertos. */
  externallyPaused: boolean
  onAdd: AddHandler
  onOpenDetails: (product: Product) => void
}

interface Pose {
  x: number
  y: number
  scale: number
  rotation: number
  rotationY: number
  opacity: number
  blur: number
  z: number
}

/** Foco que llegó por teclado (:focus-visible). Un clic o toque en una flecha no pausa el carrusel. */
function isKeyboardFocus(el: EventTarget) {
  try {
    return el instanceof HTMLElement && el.matches(':focus-visible')
  } catch {
    return false
  }
}

/** Proporción alto/ancho de la imagen (1 para los volúmenes de muestra). */
function heroAspect(p: Product) {
  const a = resolveAsset(p.imageAssetId)
  return a.src && a.width && a.height ? Math.min(1, a.height / a.width) : 1
}

/** Distancia circular del índice i al activo, en el rango aproximado [-n/2, n/2]. */
function circularOffset(i: number, active: number, n: number) {
  let d = (((i - active) % n) + n) % n
  if (d > n / 2) d -= n
  return d
}

/**
 * Posiciones de la escena. pw = ancho del producto activo en px.
 * Escritorio: activo + 2 vecinos (0,78; 13°) + 2 extremos parcialmente recortados (0,6).
 * Móvil: activo + 2 vecinos parciales; extremos ocultos.
 */
function poseFor(offset: number, pw: number, mobile: boolean, blurAllowed: boolean): Pose {
  const a = Math.abs(offset)
  const s = Math.sign(offset)
  if (a === 0) return { x: 0, y: 0, scale: 1, rotation: 0, rotationY: 0, opacity: 1, blur: 0, z: 10 }
  if (a === 1)
    return {
      x: s * pw * (mobile ? 0.9 : 0.86),
      y: -pw * (mobile ? 0.06 : 0.1),
      scale: mobile ? 0.74 : 0.78,
      rotation: s * 13,
      rotationY: -s * 16,
      opacity: 1,
      blur: blurAllowed ? 0.6 : 0,
      z: 8,
    }
  if (a === 2)
    return {
      x: s * pw * (mobile ? 1.75 : 1.78),
      y: pw * 0.02,
      scale: 0.6,
      rotation: s * 20,
      rotationY: -s * 22,
      opacity: mobile ? 0 : 1,
      blur: blurAllowed ? 1.6 : 0,
      z: 6,
    }
  return { x: s * pw * 2.5, y: pw * 0.12, scale: 0.45, rotation: s * 24, rotationY: -s * 26, opacity: 0, blur: 0, z: 1 }
}

const toVars = (p: Pose) => ({
  x: p.x,
  y: p.y,
  scale: p.scale,
  rotation: p.rotation,
  rotationY: p.rotationY,
  opacity: p.opacity,
  filter: `blur(${p.blur}px)`,
})

export function Hero({ products, externallyPaused, onAdd, onOpenDetails }: Props) {
  const n = products.length
  const [active, setActive] = useState(0)
  const [variantChoice, setVariantChoice] = useState<Record<string, string>>({})
  const [variantHint, setVariantHint] = useState(false)
  /** Pausa elegida con el botón: detiene flotación y reproducción automática. */
  const [userPaused, setUserPaused] = useState(false)
  /** El último cambio lo hizo el usuario: el siguiente avance automático espera un poco más. */
  const [manualLast, setManualLast] = useState(false)
  /* Interacción en curso: mientras dure, el temporizador no cambia de producto. */
  const [keyboardFocus, setKeyboardFocus] = useState(false) // foco visible (teclado) dentro de los controles
  const [pointerInPanel, setPointerInPanel] = useState(false) // ratón sobre el bloque de nombre, sabores y acciones
  const [pointerHeld, setPointerHeld] = useState(false) // dedo o botón pulsado sobre la escena (arrastre)
  const [choosingVariant, setChoosingVariant] = useState(false) // eligió sabor y aún no añadió ni navegó
  /** Texto del anuncio para lectores de pantalla: solo cambios manuales. */
  const [announcement, setAnnouncement] = useState('')
  const changeSource = useRef<'auto' | 'manual'>('auto')
  const [inView, setInView] = useState(true)
  const [tabVisible, setTabVisible] = useState(() => (typeof document === 'undefined' ? true : !document.hidden))
  const [pw, setPw] = useState(0)

  const reduced = usePrefersReducedMotion()
  const mobile = useMediaQuery('(max-width: 767px)')

  const sectionRef = useRef<HTMLElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const slotRefs = useRef<(HTMLDivElement | null)[]>([])
  const floatRefs = useRef<(HTMLDivElement | null)[]>([])
  const shadowRefs = useRef<(HTMLDivElement | null)[]>([])
  const prevOffsets = useRef<number[] | null>(null)
  const floatTl = useRef<gsap.core.Timeline | null>(null)
  const activeRef = useRef(active)
  activeRef.current = active

  const titleId = useId()
  const variantGroupId = useId()
  const product = products[active]
  const chosenVariantId = product ? variantChoice[product.id] ?? null : null
  const chosenVariant = product?.variants.find((v) => v.id === chosenVariantId) ?? null

  /** Cambio de producto hecho por la persona (flechas, arrastre o toque en un vecino). */
  const selectManually = useCallback(
    (next: (a: number) => number) => {
      changeSource.current = 'manual'
      setVariantHint(false)
      setChoosingVariant(false)
      setManualLast(true)
      setActive((a) => next(a))
    },
    [],
  )
  const go = useCallback((dir: 1 | -1) => selectManually((a) => (a + dir + n) % n), [n, selectManually])

  // Respeta prefers-reduced-motion: sin avance automático; flechas, arrastre y selección siguen funcionando.
  const autoplayEnabled = !reduced && n > 1 && (mobile ? config.hero.mobileAutoplay : config.hero.desktopAutoplay)
  const intervalMs = Math.max(3000, config.hero.autoplayIntervalMs ?? 4500)

  /* -------- tamaño del producto según el escenario (ResizeObserver) -------- */
  useLayoutEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const measure = () => {
      const { width, height } = stage.getBoundingClientRect()
      // Mismo corte que el CSS y las poses (≤ 767 px); en tabletas verticales se limita a 440 px.
      const isMobile = window.matchMedia('(max-width: 767px)').matches
      const size = isMobile ? Math.min(width * 0.72, height * 1.25, 440) : Math.min(width * 0.36, height * 1.45, 620)
      setPw(Math.max(96, Math.round(size)))
      // El disco se ancla a la altura real del escenario (ver .hero__disc en CSS).
      sceneRef.current?.style.setProperty('--stage-h', `${Math.round(height)}px`)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(stage)
    return () => ro.disconnect()
  }, [])

  /* -------- posiciones: GSAP anima; si GSAP falla, el CSS por data-offset sirve de respaldo -------- */
  useLayoutEffect(() => {
    if (!pw || !n) return
    const blurAllowed = !mobile && !reduced
    const offsets = products.map((_, i) => circularOffset(i, active, n))
    const first = prevOffsets.current === null
    try {
      offsets.forEach((o, i) => {
        const el = slotRefs.current[i]
        if (!el) return
        const pose = poseFor(o, pw, mobile, blurAllowed)
        gsap.set(el, { zIndex: pose.z })
        if (first || reduced) {
          gsap.killTweensOf(el)
          gsap.set(el, toVars(pose))
          return
        }
        const prev = prevOffsets.current?.[i]
        if (prev !== undefined && Math.abs(o - prev) > 1) {
          // Da la vuelta: entra desde fuera del borde en lugar de cruzar la escena.
          gsap.set(el, { ...toVars(poseFor(o + Math.sign(o || 1), pw, mobile, blurAllowed)), opacity: 0 })
        }
        gsap.to(el, { ...toVars(pose), duration: mobile ? 0.7 : 0.85, ease: 'power3.inOut', overwrite: 'auto' })
      })
      if (reduced && !first) {
        const el = slotRefs.current[active]
        if (el) gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.2 })
      }
      stageRef.current?.classList.add('is-animated')
    } catch {
      stageRef.current?.classList.remove('is-animated')
    }
    prevOffsets.current = offsets
  }, [active, pw, mobile, reduced, n, products])

  /* -------- flotación ambiental (wrapper separado del de posición) -------- */
  useEffect(() => {
    if (reduced) return
    const amp = mobile ? 5 : 9
    let tl: gsap.core.Timeline | null = null
    try {
      tl = gsap.timeline({ repeat: -1, yoyo: true, defaults: { ease: 'sine.inOut', duration: 2.5 } })
      floatRefs.current.forEach((el, i) => {
        if (!el) return
        const delay = (i % 3) * 0.6
        tl!.fromTo(el, { y: 0 }, { y: -amp }, delay * 0.3)
        const sh = shadowRefs.current[i]
        if (sh) tl!.fromTo(sh, { scaleX: 1, opacity: 0.55 }, { scaleX: 0.86, opacity: 0.38 }, delay * 0.3)
      })
      floatTl.current = tl
    } catch {
      floatTl.current = null
    }
    return () => {
      tl?.kill()
      floatTl.current = null
      floatRefs.current.forEach((el) => el && gsap.set(el, { clearProps: 'transform' }))
    }
  }, [reduced, mobile, n])

  /* Decisión única de movimiento. La flotación ambiental y el avance automático comparten las mismas
     pausas de contexto; el avance además se detiene mientras haya interacción. */
  const contextAllows = !reduced && !externallyPaused && !userPaused && inView && tabVisible
  const interacting = keyboardFocus || pointerInPanel || pointerHeld || choosingVariant
  const running = contextAllows
  const autoplayRunning = autoplayEnabled && contextAllows && !interacting

  /* Anuncio discreto solo para cambios manuales (no durante el avance automático). */
  useEffect(() => {
    const p = products[active]
    if (changeSource.current === 'manual' && p) setAnnouncement(`${p.name}, ${active + 1} de ${n}`)
    changeSource.current = 'auto'
  }, [active, n, products])

  /* -------- reproducción automática: un temporizador por producto, se reinicia en cada cambio -------- */
  // Tiempo restante del producto actual: una pausa temporal (hover/foco) no reinicia la cuenta.
  const remaining = useRef(intervalMs)
  useEffect(() => {
    // Tras un cambio manual se da un poco más de tiempo antes de seguir solo.
    remaining.current = manualLast ? intervalMs + 1500 : intervalMs
  }, [active, intervalMs, manualLast])
  useEffect(() => {
    if (!autoplayRunning) return
    const started = performance.now()
    const t = window.setTimeout(() => {
      setVariantHint(false)
      setManualLast(false)
      setActive((a) => (a + 1) % n)
    }, remaining.current)
    return () => {
      window.clearTimeout(t)
      remaining.current = Math.max(0, remaining.current - (performance.now() - started))
    }
  }, [autoplayRunning, active, n])
  useEffect(() => {
    const tl = floatTl.current
    if (!tl) return
    if (running) tl.play()
    else tl.pause()
  }, [running, reduced, mobile, n])

  /* -------- pausa fuera de pantalla y pestaña oculta -------- */
  useEffect(() => {
    const section = sectionRef.current
    if (!section) return
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.05 })
    io.observe(section)
    const onVis = () => setTabVisible(!document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      io.disconnect()
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])

  /* -------- arrastre horizontal; el scroll vertical lo gestiona el navegador (touch-action: pan-y) -------- */
  const drag = useRef<{ id: number; x: number; y: number; dx: number; horizontal: boolean | null } | null>(null)

  const releaseHold = useRef<(() => void) | null>(null)
  useEffect(() => () => releaseHold.current?.(), [])
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, horizontal: null }
    // Mantener pulsado pausa el avance; se libera al soltar o cancelar en cualquier parte de la página.
    setPointerHeld(true)
    releaseHold.current?.()
    const release = () => {
      setPointerHeld(false)
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
      releaseHold.current = null
    }
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    releaseHold.current = release
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (d.horizontal === null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      d.horizontal = Math.abs(dx) > Math.abs(dy)
      if (d.horizontal) {
        try {
          ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
        } catch {
          /* el puntero ya no está activo: el arrastre sigue funcionando sin captura */
        }
      }
    }
    if (d.horizontal) {
      d.dx = dx
      if (trackRef.current && !reduced) gsap.set(trackRef.current, { x: dx * 0.35 })
    }
  }
  const endDrag = (e: React.PointerEvent, cancelled = false) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    if (trackRef.current) gsap.to(trackRef.current, { x: 0, duration: 0.4, ease: 'power2.out' })
    if (cancelled) return
    const threshold = Math.min(70, (pw || 300) * 0.2)
    if (d.horizontal && Math.abs(d.dx) > threshold) {
      go(d.dx < 0 ? 1 : -1)
      return
    }
    if (!d.horizontal) {
      // Toque/clic sobre un vecino: lo convierte en activo.
      const slot = (e.target as HTMLElement).closest<HTMLElement>('[data-index]')
      if (slot) {
        const idx = Number(slot.dataset.index)
        if (Number.isInteger(idx) && idx !== activeRef.current) selectManually(() => idx)
      }
    }
  }

  if (!product) return null

  const needsVariant = product.requiresVariantSelection && product.variants.length > 0
  // Falta elegir → el botón guía al selector; elegido y agotado → bloqueado con explicación.
  const block = addBlockReason(product, chosenVariant)
  const addDisabled = block !== null && block !== 'needs_variant'
  const blockText = addDisabled && block ? addBlockMessage(block, product, chosenVariant) : null
  const priceText = chosenVariant ? formatMinor(effectivePriceMinor(product, chosenVariant)) : productPriceLabel(product)
  const availText = availabilityLabel(chosenVariant ? chosenVariant.availability : productAvailability(product))

  const handleAdd = () => {
    // Captura el producto y la variante seleccionados en ESTE momento.
    const p = products[activeRef.current]
    const vId = p ? variantChoice[p.id] ?? null : null
    if (!p) return
    const reason = addBlockReason(p, p.variants.find((v) => v.id === vId) ?? null)
    if (reason === 'needs_variant') {
      setVariantHint(true)
      document.getElementById(`${variantGroupId}-0`)?.focus()
      return
    }
    if (reason) return // el controlador tampoco lo aceptaría; el botón ya muestra el motivo
    setVariantHint(false)
    const outcome = onAdd(p, vId)
    if (outcome.added > 0) setChoosingVariant(false)
  }

  const ambient = autoplayEnabled || (!reduced && config.hero.showPauseWhenAmbientMotion)
  // Solo el botón de pausa detiene el carrusel; tocar flechas o arrastrar únicamente reinicia la cuenta.
  const showsPaused = userPaused
  const togglePause = () => setUserPaused((p) => !p)
  const pauseLabel = showsPaused
    ? autoplayEnabled ? 'Reanudar carrusel automático' : 'Reanudar movimiento'
    : autoplayEnabled ? 'Pausar carrusel automático' : 'Pausar movimiento'

  return (
    <section className="hero" ref={sectionRef} aria-labelledby={titleId}>
      <div className="hero__intro">
        <h1 id={titleId} className="hero__title" aria-label={config.hero.title}>
          {/* Palabras con máscara para la entrada; el aria-label conserva la lectura de corrido. */}
          {config.hero.title.split(' ').map((w, i) => (
            <Fragment key={i}>
              {i > 0 && ' '}
              <span className="word" aria-hidden="true">
                <span>{w}</span>
              </span>
            </Fragment>
          ))}
        </h1>
        <p className="hero__subtitle">{config.hero.subtitle}</p>
      </div>

      <div
        className="hero__scene"
        ref={sceneRef}
      >
        <div className="hero__disc" aria-hidden="true">
          <svg viewBox="0 0 1000 1000" className="hero__disc-svg" focusable="false">
            <defs>
              <path id="mellow-arc" d="M 75,500 A 425,425 0 0 1 925,500" />
            </defs>
            <circle cx="500" cy="500" r="500" className="hero__disc-fill" />
            <text className="hero__arc-text">
              <textPath href="#mellow-arc" startOffset="50%" textAnchor="middle">
                {config.hero.arcText}
              </textPath>
            </text>
          </svg>
        </div>

        <div
          className="hero__stage"
          ref={stageRef}
          style={{ ['--pw' as string]: `${pw}px` }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => endDrag(e)}
          onPointerCancel={(e) => endDrag(e, true)}
          aria-hidden="true"
        >
          <div className="hero__track" ref={trackRef}>
            {products.map((p, i) => {
              const o = circularOffset(i, active, n)
              return (
                <div
                  key={p.id}
                  style={{ ['--ar' as string]: String(heroAspect(p)) }}
                  className="hero__slot"
                  data-index={i}
                  data-offset={Math.max(-3, Math.min(3, o))}
                  ref={(el) => (slotRefs.current[i] = el)}
                >
                  <div className="hero__shadow" ref={(el) => (shadowRefs.current[i] = el)} />
                  <div className="hero__float" ref={(el) => (floatRefs.current[i] = el)}>
                    <ProductVisual product={p} index={i} decorative priority={i === 0} sizes="(max-width: 767px) 60vw, 30vw" />
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div
          className="hero__panel"
          role="group"
          aria-roledescription="carrusel"
          aria-label="Cake Boxes destacados"
          onPointerEnter={(e) => e.pointerType === 'mouse' && setPointerInPanel(true)}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setPointerInPanel(false)}
          onFocus={(e) => setKeyboardFocus(isKeyboardFocus(e.target))}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setKeyboardFocus(false)
          }}
        >
          <div className="hero__controls">
            <button type="button" className="icon-btn icon-btn--light" onClick={() => go(-1)} aria-label="Cake Box anterior">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
            </button>
            <span className="hero__counter" aria-hidden="true">
              {String(active + 1).padStart(2, '0')} / {String(n).padStart(2, '0')}
              {autoplayEnabled && !userPaused && (
                <span
                  key={`${active}-${manualLast ? 'm' : 'a'}`}
                  className="hero__progress"
                  data-running={autoplayRunning ? 'true' : 'false'}
                  style={{ animationDuration: `${manualLast ? intervalMs + 1500 : intervalMs}ms` }}
                />
              )}
            </span>
            <button type="button" className="icon-btn icon-btn--light" onClick={() => go(1)} aria-label="Cake Box siguiente">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
            </button>
            {ambient && (
              <button
                type="button"
                className="icon-btn icon-btn--light icon-btn--ghost"
                onClick={togglePause}
                aria-pressed={showsPaused}
                aria-label={pauseLabel}
                title={pauseLabel}
              >
                {showsPaused ? (
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z" className="fill" /></svg>
                ) : (
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5v14M15 5v14" /></svg>
                )}
              </button>
            )}
          </div>

          <div className="hero__product">
            {/* Solo se anuncian los cambios manuales; el avance automático no genera anuncios. */}
            <p className="visually-hidden" aria-live="polite" aria-atomic="true">
              {announcement}
            </p>
            {productTag(product) && <span className="tag tag--accent">{productTag(product)}</span>}
            <h2 className="hero__product-name">
              <button type="button" className="link-btn" onClick={() => onOpenDetails(product)}>
                {product.name}
              </button>
            </h2>
            <p className="hero__product-meta">
              <span>{priceText}</span>
              <span aria-hidden="true"> · </span>
              <span>{availText}</span>
            </p>

            {needsVariant && (
              <fieldset className={`chips${variantHint ? ' chips--hint' : ''}`} aria-describedby={variantHint ? `${variantGroupId}-hint` : undefined}>
                <legend className="visually-hidden">{variantGroupLabel(product)} de {product.name}</legend>
                {product.variants.map((v, vi) => (
                  <label key={v.id} className="chip">
                    <input
                      type="radio"
                      id={`${variantGroupId}-${vi}`}
                      name={`hero-variant-${product.id}`}
                      value={v.id}
                      checked={chosenVariantId === v.id}
                      onChange={() => {
                        setVariantHint(false)
                        setChoosingVariant(true)
                        setVariantChoice((c) => ({ ...c, [product.id]: v.id }))
                      }}
                    />
                    <span>
                      {v.name}
                      {v.availability === 'out_of_stock' && <span className="chip__note"> · Agotado</span>}
                    </span>
                  </label>
                ))}
                {variantHint && (
                  <span id={`${variantGroupId}-hint`} className="chips__hint" role="alert">
                    Elige {variantChoiceNoun(product)} para añadir.
                  </span>
                )}
              </fieldset>
            )}
            {blockText && (
              <p id={`${variantGroupId}-block`} className="hero__block" role="status">
                {blockText}
              </p>
            )}
          </div>

          <div className="hero__actions">
            <button
              type="button"
              className="btn btn--cream"
              onClick={handleAdd}
              disabled={addDisabled}
              aria-describedby={blockText ? `${variantGroupId}-block` : undefined}
              aria-label={addAriaLabel(product)}
            >
              {addButtonText(product)}
            </button>
            <a className="btn btn--accent" href="#catalogo">
              {config.hero.primaryCta}
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}
