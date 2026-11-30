import { useEffect, useId, useState } from 'react'
import {
  MODE,
  IS_DEMO,
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  config,
  formatMinor,
  isCommerciallyOrderable,
  normalizePhone,
  PRODUCTS,
} from '../lib/catalog'
import { cartCount, resolveLines, type CartAction, type CartState } from '../lib/cart'
import { useModalDialog } from '../lib/hooks'
import { ProductVisual } from './ProductVisual'
import { QuantityStepper } from './QuantityStepper'

interface Props {
  open: boolean
  onClose: () => void
  state: CartState
  dispatch: (a: CartAction) => void
  restoredNotice: string | null
  onDismissRestored: () => void
}

type Status = null | 'demo' | 'whatsapp-opened' | 'whatsapp-error' | 'revalidate'

export function CartDrawer({ open, onClose, state, dispatch, restoredNotice, onDismissRestored }: Props) {
  const ref = useModalDialog(open, onClose)
  const titleId = useId()
  const [status, setStatus] = useState<Status>(null)
  const [deliveryMode, setDeliveryMode] = useState('')
  const [note, setNote] = useState('')

  const lines = resolveLines(state)
  const count = cartCount(state)
  const allPricesKnown = lines.length > 0 && lines.every((l) => l.lineMinor !== null) && !!config.currency
  const subtotal = allPricesKnown ? lines.reduce((s, l) => s + (l.lineMinor as number), 0) : null
  const attentionLines = lines.filter((l) => l.attention)
  const locations = config.locations
  const showLocation = !IS_DEMO && locations.length > 1
  const location = locations.find((l) => l.id === state.locationId) ?? (locations.length === 1 ? locations[0] : null)

  // Cualquier cambio en la selección invalida el último estado mostrado.
  useEffect(() => setStatus(null), [state])

  const close = () => ref.current?.close()

  const goCatalog = () => {
    const el = document.getElementById('catalogo')
    // El foco va al catálogo (no vuelve al botón del carrito) y la página se desplaza hasta él.
    ref.setReturnFocus(el)
    close()
    requestAnimationFrame(() =>
      el?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }),
    )
  }

  // Enlace real (no window.open): con noopener, window.open devuelve null aunque abra, y los bloqueadores
  // de ventanas lo frenan. Un <a target="_blank"> lo abre el propio navegador en respuesta al clic.
  const whatsappUrl =
    MODE === 'whatsapp'
      ? buildWhatsAppUrl(
          location?.whatsappNumber && normalizePhone(location.whatsappNumber) ? location.whatsappNumber : config.whatsappNumber,
          buildWhatsAppMessage(
            lines.map((l) => ({ name: l.product.name, variantName: l.variant?.name ?? null, quantity: l.line.quantity, lineMinor: l.lineMinor })),
            { locationName: location?.name ?? null, deliveryMode: deliveryMode || null, note },
          ),
        )
      : null

  const onWhatsAppClick = (e: React.MouseEvent) => {
    // Revalidación final con el catálogo y la sede actuales, justo antes de abrir WhatsApp.
    const fresh = resolveLines(state)
    if (!fresh.length || fresh.some((l) => l.attention || !isCommerciallyOrderable(l.product, l.variant))) {
      e.preventDefault()
      setStatus('revalidate')
      return
    }
    setStatus('whatsapp-opened')
  }

  const whatsappBlocked =
    MODE === 'whatsapp' &&
    (lines.length === 0 ||
      attentionLines.length > 0 ||
      (showLocation && !state.locationId) ||
      (config.delivery.modes.length > 1 && !deliveryMode) ||
      lines.some((l) => !isCommerciallyOrderable(l.product, l.variant)))

  return (
    <dialog ref={ref} className="drawer" aria-labelledby={titleId}>
      <div className="drawer__panel">
        <div className="drawer__head">
          <h2 id={titleId} className="drawer__title">
            Tu selección {count > 0 && <span className="drawer__count">({count})</span>}
          </h2>
          <button type="button" className="icon-btn" onClick={close} aria-label="Cerrar tu selección">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>

        {IS_DEMO && <p className="notice notice--demo">{config.display.demoNotice}</p>}
        {restoredNotice && (
          <div className="notice notice--warn" role="status">
            <span>{restoredNotice}</span>
            <button type="button" className="link-btn" onClick={onDismissRestored}>Entendido</button>
          </div>
        )}

        {showLocation && (
          <div className="drawer__field">
            <label htmlFor={`${titleId}-loc`}>Sede</label>
            <select id={`${titleId}-loc`} value={state.locationId ?? ''} onChange={(e) => dispatch({ type: 'location', locationId: e.target.value || null })}>
              <option value="">Elige una sede</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          </div>
        )}
        {attentionLines.length > 0 && (
          <p className="notice notice--warn" role="status">
            {attentionLines.length === 1 ? 'Un artículo necesita' : `${attentionLines.length} artículos necesitan`} atención. Revisa los marcados antes de continuar; tu selección no se ha borrado.
          </p>
        )}

        {lines.length === 0 ? (
          <div className="drawer__empty">
            <p>Tu selección está vacía.</p>
            <button type="button" className="btn btn--primary" onClick={goCatalog}>Añadir un Cake Box</button>
          </div>
        ) : (
          <ul className="drawer__lines">
            {lines.map((l) => (
              <li key={l.key} className={`line${l.attention ? ' line--attention' : ''}`}>
                <div className="line__thumb">
                  <ProductVisual product={l.product} index={Math.max(0, PRODUCTS.findIndex((p) => p.id === l.product.id))} decorative />
                </div>
                <div className="line__info">
                  <p className="line__name">{l.product.name}</p>
                  {l.variant && <p className="line__variant">{l.variant.name}</p>}
                  <p className="line__price">{formatMinor(l.lineMinor)}</p>
                  {l.attention && <p className="line__attention">{l.attention}</p>}
                  {l.line.quantity >= l.max && <p className="line__limit">{IS_DEMO ? `Máximo de la demostración: ${l.max}` : `Límite: ${l.max}`}</p>}
                </div>
                <div className="line__controls">
                  <QuantityStepper
                    value={l.line.quantity}
                    min={1}
                    max={l.max}
                    allowZero
                    itemName={l.variant ? `${l.product.name}, ${l.variant.name}` : l.product.name}
                    onChange={(q) => dispatch({ type: 'set', key: l.key, quantity: q })}
                  />
                  <button type="button" className="link-btn line__remove" onClick={() => dispatch({ type: 'remove', key: l.key })}>
                    Eliminar<span className="visually-hidden"> {l.product.name}{l.variant ? `, ${l.variant.name}` : ''}</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {lines.length > 0 && (
          <div className="drawer__foot">
            <dl className="totals">
              <div>
                <dt>Subtotal</dt>
                <dd>{subtotal === null ? config.display.unknownPriceText : formatMinor(subtotal)}</dd>
              </div>
            </dl>
            {subtotal === null && <p className="fine">Hay precios por confirmar; por eso no se muestra un total.</p>}
            <p className="fine">{config.display.unknownDeliveryText}.</p>

            {MODE === 'whatsapp' && (
              <>
                {config.delivery.modes.length > 0 && (
                  <div className="drawer__field">
                    <label htmlFor={`${titleId}-mode`}>Modalidad</label>
                    <select id={`${titleId}-mode`} value={deliveryMode} onChange={(e) => setDeliveryMode(e.target.value)}>
                      <option value="">Elige una modalidad</option>
                      {config.delivery.modes.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="drawer__field">
                  <label htmlFor={`${titleId}-note`}>Nota para la tienda (opcional)</label>
                  <textarea id={`${titleId}-note`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={280} />
                </div>
                {whatsappUrl && !whatsappBlocked ? (
                  <a className="btn btn--primary btn--block" href={whatsappUrl} target="_blank" rel="noopener noreferrer" onClick={onWhatsAppClick}>
                    Enviar pedido por WhatsApp<span className="visually-hidden"> (se abre en otra pestaña)</span>
                  </a>
                ) : (
                  <button type="button" className="btn btn--primary btn--block" disabled>
                    Enviar pedido por WhatsApp
                  </button>
                )}
                {!whatsappUrl && <p className="fine">El número de WhatsApp configurado no es válido.</p>}
              </>
            )}

            {MODE === 'demo' && (
              <button type="button" className="btn btn--primary btn--block" onClick={() => setStatus('demo')}>
                Continuar con el pedido
              </button>
            )}

            <div role="status" aria-live="polite" className="drawer__status">
              {status === 'demo' && (
                <p className="notice notice--info">
                  Este recorrido es una demostración. El canal de pedidos aún no está configurado, así que no se envía ni se confirma ninguna compra.
                </p>
              )}
              {status === 'whatsapp-opened' && (
                <p className="notice notice--info">
                  Abrimos WhatsApp con tu solicitud en otra pestaña. El pedido queda pendiente de confirmación de la tienda; si no se abrió, vuelve a pulsar el botón.
                </p>
              )}
              {status === 'revalidate' && (
                <p className="notice notice--warn">Algunos artículos cambiaron de disponibilidad. Revisa los marcados; no se envió nada.</p>
              )}
              {status === 'whatsapp-error' && (
                <p className="notice notice--warn">No pudimos preparar el enlace de WhatsApp: el número configurado no es válido.</p>
              )}
            </div>

            <button type="button" className="btn btn--ghost btn--block" onClick={goCatalog}>Seguir explorando</button>
          </div>
        )}
      </div>
    </dialog>
  )
}
