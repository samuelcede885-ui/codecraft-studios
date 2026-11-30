import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { playIntro, revealOnScroll } from './lib/motion'
import { IS_DEMO, PRODUCTS, addBlockMessage, config, findVariant, isSample, modeInfo, type Product } from './lib/catalog'
import { cartCount, cartReducer, loadCart, planAdd, saveCart, type AddOutcome, type CartAction } from './lib/cart'
import { Header } from './components/Header'
import { Hero } from './components/Hero'
import { Catalog } from './components/Catalog'
import { ProductDialog } from './components/ProductDialog'
import { CartDrawer } from './components/CartDrawer'
import { Faq, Footer, HowToOrder, Editorial } from './components/Sections'
import { Toast, type ToastMessage } from './components/Toast'

const initial = typeof window !== 'undefined' ? loadCart() : { state: { lines: [], locationId: null }, dropped: 0 }

export type AddHandler = (product: Product, variantId: string | null, quantity?: number) => AddOutcome

/** Texto del aviso según lo que realmente cambió en el carrito. */
function outcomeMessage(product: Product, variantId: string | null, o: AddOutcome): ToastMessage {
  const variant = findVariant(product, variantId)
  const name = variant ? `${product.name} · ${variant.name}` : product.name
  const where = isSample(product) ? 'tu selección de muestra' : IS_DEMO ? 'tu selección (demostración)' : 'tu selección'
  switch (o.status) {
    case 'added':
      return { tone: 'ok', text: o.added > 1 ? `${o.added} × ${name} añadidos a ${where}` : `${name} añadido a ${where}` }
    case 'partial':
      return {
        tone: 'warn',
        text: `Solo se añadió ${o.added} de ${o.requested}: ${name} llegó al máximo de ${o.max} por artículo.`,
      }
    case 'at_limit':
      return { tone: 'warn', text: `${name} ya tiene el máximo de ${o.max} en tu selección. No se añadió nada.` }
    case 'blocked':
      return {
        tone: 'warn',
        text:
          o.reason && o.reason !== 'unknown_product'
            ? addBlockMessage(o.reason, product, variant)
            : `${product.name} ya no está en el catálogo.`,
      }
  }
}

export default function App() {
  const [cart, dispatch] = useReducer(cartReducer, initial.state)
  // Copia síncrona del carrito: varias pulsaciones seguidas se calculan sobre el estado ya actualizado.
  const cartRef = useRef(initial.state)
  const [cartOpen, setCartOpen] = useState(false)
  const [detail, setDetail] = useState<Product | null>(null)
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const [restoredNotice, setRestoredNotice] = useState<string | null>(
    initial.dropped > 0 ? 'Algunos artículos guardados ya no están en el catálogo actual y no se recuperaron.' : null,
  )
  const toastTimer = useRef<number | undefined>(undefined)

  useEffect(() => saveCart(cart), [cart])

  // Entrada: se prepara antes del primer pintado para que nada aparezca «de golpe».
  const pageRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const root = pageRef.current
    if (!root) return
    const stopIntro = playIntro(root)
    const stopReveal = revealOnScroll(
      root,
      '.section__head, .product-card, .how__step, .how__cta, .editorial__media, .editorial__copy, .site-footer__inner, .site-footer__note',
    )
    return () => {
      stopIntro()
      stopReveal()
    }
  }, [])
  useEffect(() => {
    if (modeInfo.issues.length) console.warn('[MELLOW] El modo solicitado no está disponible:', modeInfo.issues)
  }, [])
  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  const dispatchCart = useCallback((action: CartAction) => {
    cartRef.current = cartReducer(cartRef.current, action)
    dispatch(action)
  }, [])

  const showToast = useCallback((msg: ToastMessage) => {
    setToast(msg)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), msg.tone === 'warn' ? 5000 : 3600)
  }, [])

  const add = useCallback<AddHandler>(
    (product, variantId, quantity = 1) => {
      const outcome = planAdd(cartRef.current, product.id, variantId, quantity)
      if (outcome.added > 0) dispatchCart({ type: 'add', productId: product.id, variantId, quantity: outcome.added })
      showToast(outcomeMessage(product, variantId, outcome))
      return outcome
    },
    [dispatchCart, showToast],
  )

  const openCart = useCallback(() => {
    setToast(null)
    setCartOpen(true)
  }, [])

  return (
    <div ref={pageRef} className="page">
      <a className="skip-link" href="#catalogo">Saltar al catálogo</a>
      {IS_DEMO && (
        <aside className="demo-bar" aria-label="Aviso">
          {config.display.demoNotice}
        </aside>
      )}
      <Header count={cartCount(cart)} onOpenCart={openCart} />
      <main id="inicio">
        <Hero products={PRODUCTS} externallyPaused={cartOpen || detail !== null} onAdd={add} onOpenDetails={setDetail} />
        <Catalog products={PRODUCTS} onAdd={add} onOpenDetails={setDetail} />
        <Editorial />
        <HowToOrder />
        <Faq />
      </main>
      <Footer />

      <ProductDialog product={detail} onClose={() => setDetail(null)} onAdd={add} />
      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        state={cart}
        dispatch={dispatchCart}
        restoredNotice={restoredNotice}
        onDismissRestored={() => setRestoredNotice(null)}
      />
      <Toast message={toast} onOpenCart={openCart} />
    </div>
  )
}
