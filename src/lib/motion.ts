/**
 * Animaciones de entrada (GSAP). Son una mejora progresiva:
 * - Con prefers-reduced-motion no se ejecutan.
 * - Si GSAP falla, la página queda tal cual, visible y usable.
 * - Los botones funcionan desde el primer instante; la secuencia dura ~1,4 s.
 * Cada función devuelve una limpieza que revierte todo (útil en StrictMode y al desmontar).
 */
import { gsap } from 'gsap'

const prefersReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Secuencia de carga: cabecera → titular → disco y arco → tortas → panel. */
export function playIntro(root: HTMLElement): () => void {
  if (prefersReduced()) return () => {}
  let ctx: gsap.Context | null = null
  try {
    ctx = gsap.context(() => {
      // fromTo con valor final explícito + clearProps: el elemento termina exactamente como estaba
      // (sin transform ni opacity en línea), aunque tenga transiciones CSS propias como .btn.
      const enter = (targets: gsap.TweenTarget, from: gsap.TweenVars, to: gsap.TweenVars, at: number) =>
        tl.fromTo(targets, from, { ...to, clearProps: 'transform,opacity' }, at)
      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } })
      enter('.demo-bar', { opacity: 0 }, { opacity: 1, duration: 0.4 }, 0)
      enter('.site-header__inner > *', { y: -14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.55, stagger: 0.07 }, 0.05)
      // Titular palabra a palabra, saliendo de una máscara.
      enter('.hero__title .word > span', { yPercent: 110 }, { yPercent: 0, duration: 0.85, ease: 'power4.out', stagger: 0.08 }, 0.1)
      enter('.hero__subtitle', { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6 }, 0.35)
      // El disco emerge desde abajo y el texto se desliza por el arco hasta su sitio.
      enter('.hero__disc-svg', { yPercent: 14, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 1.1, ease: 'expo.out' }, 0.15)
      tl.fromTo('.hero__arc-text textPath', { attr: { startOffset: '30%' } }, { attr: { startOffset: '50%' }, duration: 1.3, ease: 'expo.out' }, 0.3)
      enter('.hero__arc-text', { opacity: 0 }, { opacity: 1, duration: 0.6, ease: 'power1.out' }, 0.3)
      // Tortas: primero la central, después las vecinas y los extremos.
      const visuals = [...root.querySelectorAll<HTMLElement>('.hero__slot')]
        .sort((a, b) => Math.abs(Number(a.dataset.offset)) - Math.abs(Number(b.dataset.offset)))
        .map((slot) => slot.querySelector('.hero__float > .product-visual'))
        .filter(Boolean)
      enter(visuals, { y: 70, opacity: 0, scale: 0.9 }, { y: 0, opacity: 1, scale: 1, duration: 0.9, ease: 'back.out(1.4)', stagger: 0.09 }, 0.35)
      // (Las sombras entran con CSS: su opacidad la anima también la flotación.)
      // Panel estable: aparece pronto para no retrasar las acciones.
      // En móvil .hero__controls usa display: contents, así que se animan sus hijos (no el contenedor).
      const panel = [
        ...root.querySelectorAll('.hero__controls > *, .hero__product > :not(.visually-hidden), .hero__actions > *'),
      ]
      enter('.hero__controls', { opacity: 0 }, { opacity: 1, duration: 0.4 }, 0.45)
      enter(panel, { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.55, stagger: 0.05 }, 0.45)
    }, root)
  } catch {
    ctx?.revert()
    return () => {}
  }
  return () => ctx?.revert()
}

/**
 * Aparición al desplazarse. Solo se ocultan elementos que aún no están en pantalla,
 * y únicamente si IntersectionObserver existe; cada uno se revela una vez.
 */
export function revealOnScroll(root: HTMLElement, selector: string): () => void {
  if (prefersReduced() || !('IntersectionObserver' in window)) return () => {}
  const vh = window.innerHeight
  const targets = [...root.querySelectorAll<HTMLElement>(selector)].filter((el) => el.getBoundingClientRect().top > vh * 0.92)
  if (!targets.length) return () => {}
  let io: IntersectionObserver | null = null
  try {
    gsap.set(targets, { opacity: 0, y: 36 })
    io = new IntersectionObserver(
      (entries) => {
        const shown = entries.filter((e) => e.isIntersecting).map((e) => e.target as HTMLElement)
        if (!shown.length) return
        shown.forEach((el) => io?.unobserve(el))
        gsap.to(shown, { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out', stagger: 0.09, clearProps: 'opacity,transform' })
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
    )
    targets.forEach((el) => io?.observe(el))
  } catch {
    gsap.set(targets, { clearProps: 'opacity,transform' })
  }
  return () => {
    io?.disconnect()
    gsap.killTweensOf(targets)
    gsap.set(targets, { clearProps: 'opacity,transform' })
  }
}
