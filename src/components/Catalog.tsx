import {
  IS_DEMO,
  addAriaLabel,
  addButtonText,
  isSample,
  productTag,
  variantGroupLabel,
  availabilityLabel,
  canAdd,
  presentationLabel,
  productAvailability,
  productPriceLabel,
  type Product,
} from '../lib/catalog'
import { ProductVisual } from './ProductVisual'

interface Props {
  products: Product[]
  onAdd: (product: Product, variantId: string | null) => void
  onOpenDetails: (product: Product) => void
}

export function Catalog({ products, onAdd, onOpenDetails }: Props) {
  const cols = products.length === 4 || products.length <= 2 ? 'two' : 'three'
  return (
    <section id="catalogo" className="section catalog" aria-labelledby="catalogo-titulo" tabIndex={-1}>
      <div className="section__head">
        <h2 id="catalogo-titulo" className="section__title">Encuentra tu favorito</h2>
        {IS_DEMO && products.some(isSample) && (
          <p className="section__lead">
            Estas son muestras de diseño mientras se confirma el menú real. Los nombres, precios y fotos llegarán con la información de la tienda.
          </p>
        )}
        {IS_DEMO && !products.some(isSample) && (
          <p className="section__lead">Cake Boxes hechos a mano. Precios en REF; en esta versión de prueba los pedidos están desactivados.</p>
        )}
      </div>

      {products.length === 0 ? (
        <p className="empty-note">El catálogo se está actualizando.</p>
      ) : (
        <ul className={`catalog__grid catalog__grid--${cols}`}>
          {products.map((p, i) => {
            const needsVariant = p.requiresVariantSelection && p.variants.length > 0
            const addable = needsVariant || canAdd(p, null)
            return (
              <li key={p.id} className="product-card">
                <div className="product-card__media">
                  <ProductVisual product={p} index={i} sizes="(max-width: 600px) 92vw, (max-width: 1024px) 46vw, 30vw" />
                  {isSample(p) ? <span className="tag tag--overlay">Muestra</span> : productTag(p) && <span className="tag tag--overlay">{productTag(p)}</span>}
                </div>
                <div className="product-card__body">
                  <h3 className="product-card__name">
                    <button type="button" className="link-btn" onClick={() => onOpenDetails(p)}>
                      {p.name}
                    </button>
                  </h3>
                  {p.description && <p className="product-card__desc">{p.description}</p>}
                  <dl className="product-card__facts">
                    <div><dt>Presentación</dt><dd>{presentationLabel(p)}</dd></div>
                    <div><dt>Precio</dt><dd>{productPriceLabel(p)}</dd></div>
                    <div><dt>Estado</dt><dd>{availabilityLabel(productAvailability(p))}</dd></div>
                  </dl>
                  <div className="product-card__actions">
                    {needsVariant ? (
                      <button type="button" className="btn btn--primary" onClick={() => onOpenDetails(p)}>
                        Elegir {variantGroupLabel(p).toLowerCase()}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn--primary"
                        disabled={!addable}
                        onClick={() => onAdd(p, null)}
                        aria-label={addAriaLabel(p)}
                      >
                        {addButtonText(p)}
                      </button>
                    )}
                    <button type="button" className="btn btn--ghost" onClick={() => onOpenDetails(p)} aria-label={`Ver detalles de ${p.name}`}>
                      Detalles
                    </button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
