import { IS_DEMO, MODE, config, resolveAsset } from '../lib/catalog'

/** Editorial: solo con fotografía aprobada. En demo se muestra el hueco identificado. */
export function Editorial() {
  const asset = resolveAsset(config.editorial.imageAssetId)
  if (!asset.src && !IS_DEMO) return null
  return (
    <section className="section editorial" aria-labelledby="editorial-titulo">
      <figure className="editorial__media">
        {asset.src ? (
          <img src={asset.src} alt="" width={1600} height={1000} loading="lazy" decoding="async" />
        ) : (
          <div className="editorial__placeholder" role="img" aria-label="Fotografía editorial pendiente">
            <span>Fotografía de textura pendiente</span>
            <small>{asset.expectedPath?.split('/').pop()}</small>
          </div>
        )}
      </figure>
      <div className="editorial__copy">
        <h2 id="editorial-titulo" className="editorial__title">{config.editorial.title}</h2>
        {config.editorial.body ? (
          <p>{config.editorial.body}</p>
        ) : (
          IS_DEMO && <p className="fine fine--light">Texto editorial pendiente de aprobación por la marca.</p>
        )}
      </div>
    </section>
  )
}

export function HowToOrder() {
  const steps =
    MODE === 'whatsapp'
      ? [
          ['Elige', 'Explora los Cake Boxes y añade los que quieras a tu selección.'],
          ['Revisa', 'Ajusta cantidades y presentaciones en tu selección.'],
          ['Envía tu solicitud', 'Te abrimos WhatsApp con el pedido listo. La tienda confirma disponibilidad, entrega y total.'],
        ]
      : [
          ['Elige', 'Explora los Cake Boxes y añade los que quieras a tu selección.'],
          ['Revisa', 'Ajusta cantidades y presentaciones en tu selección.'],
          ['Envía tu solicitud', 'El canal de pedidos está pendiente de configuración. En esta demostración no se envían pedidos.'],
        ]
  return (
    <section id="como-pedir" className="section how" aria-labelledby="como-pedir-titulo">
      <div className="section__head">
        <h2 id="como-pedir-titulo" className="section__title">Cómo pedir</h2>
      </div>
      <ol className="how__steps">
        {steps.map(([title, text], i) => (
          <li key={title} className="how__step">
            <span className="how__num" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
            <h3>{title}</h3>
            <p>{text}</p>
          </li>
        ))}
      </ol>
      <p className="how__cta">
        <a className="btn btn--primary" href="#catalogo">{config.hero.primaryCta}</a>
      </p>
    </section>
  )
}

/** Preguntas frecuentes: solo se renderizan si hay respuestas confirmadas en la configuración. */
export function Faq() {
  if (!config.faq.length) return null
  return (
    <section className="section faq" aria-labelledby="faq-titulo">
      <div className="section__head">
        <h2 id="faq-titulo" className="section__title">Preguntas frecuentes</h2>
      </div>
      <div className="faq__list">
        {config.faq.map((f) => (
          <details key={f.question} className="faq__item">
            <summary>{f.question}</summary>
            <p>{f.answer}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

export function Footer() {
  const { contacts, policies, brand } = config
  const policyLinks = Object.entries(policies).filter(([, url]) => typeof url === 'string' && url.length > 0) as [string, string][]
  const policyNames: Record<string, string> = { delivery: 'Entregas', returns: 'Devoluciones', privacy: 'Privacidad', terms: 'Términos' }
  return (
    <footer className="site-footer">
      <div className="site-footer__inner">
        <div>
          <p className="site-footer__brand">{brand.name}</p>
          {brand.taglineObserved && <p className="site-footer__tag">{brand.taglineObserved}</p>}
        </div>
        <ul className="site-footer__links">
          {brand.instagramUrl && (
            <li>
              <a href={brand.instagramUrl} target="_blank" rel="noopener noreferrer">
                Instagram @mellow.vzla<span className="visually-hidden"> (se abre en otra pestaña)</span>
              </a>
            </li>
          )}
          {contacts.email && <li><a href={`mailto:${contacts.email}`}>{contacts.email}</a></li>}
          {contacts.phone && <li><a href={`tel:${contacts.phone.replace(/[^\d+]/g, '')}`}>{contacts.phone}</a></li>}
          {policyLinks.map(([k, url]) => (
            <li key={k}><a href={url}>{policyNames[k] ?? k}</a></li>
          ))}
        </ul>
      </div>
      {IS_DEMO && (
        <p className="site-footer__note">
          Propuesta web en modo demostración. Productos, precios, sedes y canal de pedidos están pendientes de confirmar por la marca.
        </p>
      )}
    </footer>
  )
}
