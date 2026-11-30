import { useEffect, useRef, useState } from 'react'
import { config } from '../lib/catalog'

interface Props {
  count: number
  onOpenCart: () => void
}

/** Cabecera mínima: navegación a la izquierda, nombre centrado, selección a la derecha. */
export function Header({ count, onOpenCart }: Props) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuBtn = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false)
        menuBtn.current?.focus()
      }
    }
    const onClick = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node) && !menuBtn.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('click', onClick)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('click', onClick)
    }
  }, [menuOpen])

  // Si la ventana pasa a ancho de escritorio con el menú abierto, se cierra (el botón deja de existir).
  useEffect(() => {
    const mql = window.matchMedia('(min-width: 861px)')
    const onChange = () => mql.matches && setMenuOpen(false)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  const close = () => setMenuOpen(false)

  return (
    <header className="site-header">
      <div className="site-header__inner">
        <nav className="site-header__nav" aria-label="Principal">
          <ul className="site-header__links">
            <li><a href="#catalogo">Catálogo</a></li>
            <li><a href="#como-pedir">Cómo pedir</a></li>
          </ul>
          <button
            ref={menuBtn}
            type="button"
            className="icon-btn site-header__menu-btn"
            aria-expanded={menuOpen}
            aria-controls="menu-compacto"
            onClick={() => setMenuOpen((o) => !o)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 8h16M4 16h16" />}
            </svg>
            <span className="visually-hidden">Menú</span>
          </button>
          <div id="menu-compacto" ref={menuRef} className="site-header__menu" hidden={!menuOpen}>
            <a href="#catalogo" onClick={close}>Catálogo</a>
            <a href="#como-pedir" onClick={close}>Cómo pedir</a>
            {config.brand.instagramUrl && (
              <a href={config.brand.instagramUrl} target="_blank" rel="noopener noreferrer" onClick={close}>
                Instagram <span className="visually-hidden">(se abre en otra pestaña)</span>
              </a>
            )}
          </div>
        </nav>

        {/* Identificación temporal en texto: el logotipo original está pendiente (assets.manifest: logo-primary). */}
        <a className="wordmark" href="#inicio" aria-label={`${config.brand.name}, inicio`}>
          {config.brand.name}
        </a>

        <button type="button" className="cart-btn" onClick={onOpenCart} aria-label={`Abrir tu selección, ${count} ${count === 1 ? 'artículo' : 'artículos'}`}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 8h14l-1.2 11.2a1 1 0 0 1-1 .8H7.2a1 1 0 0 1-1-.8z" />
            <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
          </svg>
          <span className="cart-btn__label">Tu selección</span>
          <span className={`cart-btn__count${count ? ' is-filled' : ''}`} aria-hidden="true">{count}</span>
        </button>
      </div>
    </header>
  )
}
