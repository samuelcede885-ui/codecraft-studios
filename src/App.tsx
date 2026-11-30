import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { IS_DEMO, PRODUCTS, config, findVariant, isSample, modeInfo, type Product } from './lib/catalog'
import { cartCount, cartReducer, loadCart, saveCart } from './lib/cart'
import { Header } from './components/Header'
import { Hero } from './components/Hero'
import { Catalog } from './components/Catalog'
import { ProductDialog } from './components/ProductDialog'
import { CartDrawer } from './components/CartDrawer'
import { Editorial, Faq, Footer, HowToOrder } from './components/Sections'
import { Toast } from './components/Toast'

const initial = typeof window !== 'undefined' ? loadCart() : { state: { lines: [], locationId: null }, dropped: 0 }

export default function App() {
  const [cart, dispatch] = useReducer(cartReducer, initial.state)
  const [cartOpen, setCartOpen] = useState(false)
  const [detail, setDetail] = useState<Product | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [restoredNotice, setRestoredNotice] = useState<string | null>(
    initial.dropped > 0 ? 'Algunos artículos guardados ya no están en el catálogo actual y no se recuperaron.' : null,
  )
  const toastTimer = useRef<number | undefined>(undefined)

  useEffect(() => saveCart(cart), [cart])
  useEffect(() => {
    if (modeInfo.issues.length) console.warn('[MELLOW] El modo solicitado no está disponible:', modeInfo.issues)
  }, [])
  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3600)
  }, [])

  const add = useCallback(
    (product: Product, variantId: string | null, quantity = 1) => {
      dispatch({ type: 'add', productId: product.id, variantId, quantity })
      const v = findVariant(product, variantId)
      const name = v ? `${product.name} · ${v.name}` : product.name
      showToast(
        isSample(product)
          ? `${name} añadido a tu selección de muestra`
          : IS_DEMO
            ? `${name} añadido a tu selección (demostración)`
            : `${name} añadido a tu selección`,
      )
    },
    [showToast],
  )

  const openCart = useCallback(() => {
    setToast(null)
    setCartOpen(true)
  }, [])

  return (
    <>
      <a className="skip-link" href="#catalogo">Saltar al catálogo</a>
      {IS_DEMO && <p className="demo-bar">{config.display.demoNotice}</p>}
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
        dispatch={dispatch}
        restoredNotice={restoredNotice}
        onDismissRestored={() => setRestoredNotice(null)}
      />
      <Toast message={toast} onOpenCart={openCart} />
    </>
  )
}
