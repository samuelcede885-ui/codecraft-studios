import { useEffect, useId, useState } from 'react'
import {
  IS_DEMO,
  PRODUCTS,
  availabilityLabel,
  canAdd,
  config,
  effectivePriceMinor,
  formatMinor,
  maxQuantityFor,
  productAvailability,
  productPriceLabel,
  productTag,
  isSample,
  variantChoiceNoun,
  type Product,
} from '../lib/catalog'
import { useModalDialog } from '../lib/hooks'
import { ProductVisual } from './ProductVisual'
import { QuantityStepper } from './QuantityStepper'

interface Props {
  product: Product | null
  onClose: () => void
  onAdd: (product: Product, variantId: string | null, quantity: number) => void
}

export function ProductDialog({ product, onClose, onAdd }: Props) {
  const ref = useModalDialog(product !== null, onClose)
  const titleId = useId()
  const [variantId, setVariantId] = useState<string | null>(null)
  const [qty, setQty] = useState(1)
  const [hint, setHint] = useState(false)

  useEffect(() => {
    setVariantId(null)
    setQty(1)
    setHint(false)
  }, [product?.id])

  const index = product ? PRODUCTS.findIndex((p) => p.id === product.id) : 0
  const variant = product?.variants.find((v) => v.id === variantId) ?? null
  const needsVariant = !!product && product.requiresVariantSelection && product.variants.length > 0
  const max = product ? maxQuantityFor(product, variant) : 1
  const addable = !!product && (needsVariant ? !variant || canAdd(product, variant) : canAdd(product, null))

  const pending = product
    ? [
        product.portionCount === null && 'porciones',
        product.ingredients === null && !product.description && 'ingredientes',
        product.allergens === null && 'alérgenos',
        product.storageInstructions === null && 'conservación',
      ].filter(Boolean)
    : []

  const submit = () => {
    if (!product) return
    if (needsVariant && !variant) {
      setHint(true)
      return
    }
    onAdd(product, variant?.id ?? null, qty)
    ref.current?.close()
  }

  return (
    <dialog ref={ref} className="dialog" aria-labelledby={titleId}>
      {product && (
        <div className="dialog__panel">
          <button type="button" className="icon-btn dialog__close" onClick={() => ref.current?.close()} aria-label="Cerrar ficha">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
          <div className="dialog__media">
            <ProductVisual product={product} index={Math.max(0, index)} sizes="(max-width: 767px) 90vw, 40vw" />
          </div>
          <div className="dialog__body">
            {productTag(product) && <span className="tag tag--accent">{productTag(product)}</span>}
            <h2 id={titleId} className="dialog__title">{product.name}</h2>
            {product.description && <p>{product.description}</p>}

            <dl className="facts">
              <div><dt>Precio</dt><dd>{variant ? formatMinor(effectivePriceMinor(product, variant)) : productPriceLabel(product)}</dd></div>
              {product.size && <div><dt>Medidas</dt><dd>{product.size}</dd></div>}
              <div><dt>Estado</dt><dd>{availabilityLabel(variant ? variant.availability : productAvailability(product))}</dd></div>
            </dl>

            {needsVariant && (
              <fieldset className={`variant-list${hint ? ' variant-list--hint' : ''}`}>
                <legend>Elige {variantChoiceNoun(product)} <span className="req">(obligatorio)</span></legend>
                {product.variants.map((v) => (
                  <label key={v.id} className="variant-option">
                    <input
                      type="radio"
                      name={`variant-${product.id}`}
                      value={v.id}
                      checked={variantId === v.id}
                      onChange={() => {
                        setVariantId(v.id)
                        setHint(false)
                        setQty((q) => Math.min(q, maxQuantityFor(product, v)))
                      }}
                    />
                    <span className="variant-option__name">{v.name}</span>
                    <span className="variant-option__price">{formatMinor(effectivePriceMinor(product, v))}</span>
                  </label>
                ))}
                {hint && <p className="field-hint" role="alert">Elige {variantChoiceNoun(product)} para continuar.</p>}
              </fieldset>
            )}

            <div className="dialog__row">
              <span className="dialog__label" id={`${titleId}-qty`}>Cantidad</span>
              <QuantityStepper value={qty} min={1} max={max} onChange={setQty} labelledBy={`${titleId}-qty`} itemName={product.name} />
            </div>
            {IS_DEMO && <p className="fine">Máximo de {config.display.demoQuantityMax} por artículo en esta demostración.</p>}

            <button type="button" className="btn btn--primary btn--block" onClick={submit} disabled={!addable}>
              {isSample(product) ? 'Añadir a mi selección de muestra' : 'Añadir a mi selección'}
            </button>

            {pending.length > 0 && (
              <p className="fine">Información por confirmar: {pending.join(', ')}.</p>
            )}
          </div>
        </div>
      )}
    </dialog>
  )
}
