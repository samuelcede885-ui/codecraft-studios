/**
 * Capa de datos de MELLOW.
 * Todo lo comercial (productos, textos, sedes, modo) sale de src/data/catalog.config.json
 * y las imágenes de src/data/assets.manifest.json. Los componentes no deben
 * contener datos de producto propios.
 */
import rawConfig from '../data/catalog.config.json'
import rawManifest from '../data/assets.manifest.json'

export type Availability = 'unknown' | 'in_stock' | 'out_of_stock' | 'preorder'
export type Verification = 'pending' | 'verified'
export type Visibility = 'demo_only' | 'public' | 'hidden'
export type Mode = 'demo' | 'whatsapp' | 'online'

export interface Variant {
  id: string
  name: string
  priceMinor: number | null
  availability: Availability
  verificationStatus: Verification
  maxQuantity: number | null
}

export interface LocationStock {
  locationId: string
  /** Si se indica, el registro aplica solo a esa variante. */
  variantId?: string | null
  availability: Availability
  /** Unidades verificadas en la sede, o null si se desconocen. */
  quantity?: number | null
}

export interface Product {
  id: string
  name: string
  kind: 'design_placeholder' | 'commercial'
  visibility: Visibility
  verificationStatus: Verification
  description: string | null
  category: string
  priceMinor: number | null
  availability: Availability
  stockByLocation: LocationStock[]
  imageAssetId: string | null
  imageStatus?: string
  variants: Variant[]
  portionCount: number | null
  ingredients: string | null
  allergens: string | null
  storageInstructions: string | null
  maxQuantity: number | null
  requiresVariantSelection: boolean
  /** Etiqueta breve de la marca (p. ej. «Best seller»). */
  badge?: string | null
  /** Medidas visibles (p. ej. «43 × 9 cm»). */
  size?: string | null
  /** Nombre del grupo de variantes (p. ej. «Sabor»). */
  variantLabel?: string | null
  source?: string
}

export interface StoreLocation {
  id: string
  name: string
  whatsappNumber?: string | null
}

export interface CatalogConfig {
  mode: string
  brand: { name: string; instagramUrl: string | null; taglineObserved: string | null; logoAssetId: string | null }
  catalogStatus: Verification
  currency: string | null
  currencyMinorUnitDigits: number | null
  /** Prefijo mostrado en los precios (la tienda usa «REF»). */
  priceLabel?: string | null
  whatsappNumber: string | null
  online: { provider: string | null; serverConfigured: boolean; verificationConfigured: boolean }
  locations: StoreLocation[]
  delivery: {
    status: string
    modes: string[]
    coverage: string | null
    feeMinor: number | null
    feeStatus: string
    estimatedTime: string | null
  }
  display: {
    demoNotice: string
    unknownPriceText: string
    unknownAvailabilityText: string
    unknownDeliveryText: string
    demoProductLimit: number
    demoQuantityMax: number
  }
  hero: {
    title: string
    subtitle: string
    primaryCta: string
    arcText: string
    desktopAutoplay: boolean
    mobileAutoplay: boolean
    /** Tiempo que cada Cake Box permanece al frente durante la reproducción automática. */
    autoplayIntervalMs?: number
    showPauseWhenAmbientMotion: boolean
  }
  products: Product[]
  editorial: { title: string; body: string | null; imageAssetId: string | null; publishWhenAssetsApproved: boolean }
  faq: { question: string; answer: string }[]
  contacts: { email: string | null; phone: string | null; addresses: string[] }
  policies: Record<string, string | null>
}

export interface ProductionAsset {
  id: string
  expectedPath: string
  actualPath: string | null
  status: string
  format?: string
  width?: number
  height?: number
}

export interface AssetManifest {
  productionAssets: ProductionAsset[]
}

export const config = rawConfig as unknown as CatalogConfig
export const manifest = rawManifest as unknown as AssetManifest

/* ---------------------------------------------------------------- imágenes */

export interface ResolvedAsset {
  id: string | null
  /** URL utilizable o null si el recurso no está listo. */
  src: string | null
  /** Ruta esperada (solo documentación; nunca se usa como src). */
  expectedPath: string | null
  width: number | null
  height: number | null
}

/** Regla del contrato: solo actualPath con status "ready". expectedPath jamás es un src. */
export function resolveAsset(assetId: string | null, m: AssetManifest = manifest): ResolvedAsset {
  if (!assetId) return { id: null, src: null, expectedPath: null, width: null, height: null }
  const asset = m.productionAssets.find((a) => a.id === assetId)
  if (!asset) return { id: assetId, src: null, expectedPath: null, width: null, height: null }
  const ready = asset.status === 'ready' && typeof asset.actualPath === 'string' && asset.actualPath.length > 0
  return {
    id: assetId,
    src: ready ? asset.actualPath : null,
    expectedPath: asset.expectedPath ?? null,
    width: asset.width ?? null,
    height: asset.height ?? null,
  }
}

/* ------------------------------------------------------------------- modo */

export interface ModeResolution {
  requested: string
  effective: Mode
  /** Motivos por los que el modo solicitado no pudo activarse. */
  issues: string[]
}

/** Teléfono internacional: "+" y 8–15 dígitos, primer dígito distinto de 0. Se aceptan espacios y guiones. */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed.startsWith('+')) return null
  const digits = trimmed.slice(1).replace(/[\s-]/g, '')
  return /^[1-9]\d{7,14}$/.test(digits) ? digits : null
}

const ORDERABLE_AVAILABILITY: Availability[] = ['in_stock', 'preorder']

function hasVerifiedCurrency(cfg: CatalogConfig) {
  return typeof cfg.currency === 'string' && /^[A-Z]{3}$/.test(cfg.currency) && Number.isInteger(cfg.currencyMinorUnitDigits)
}

/** Un artículo es pedible en operación real solo con precio, moneda y disponibilidad confirmados. */
export function isCommerciallyOrderable(product: Product, variant: Variant | null, cfg: CatalogConfig = config) {
  if (product.kind !== 'commercial' || product.visibility !== 'public' || product.verificationStatus !== 'verified') return false
  if (!hasVerifiedCurrency(cfg)) return false
  if (variant) {
    return (
      variant.verificationStatus === 'verified' &&
      Number.isInteger(variant.priceMinor) &&
      ORDERABLE_AVAILABILITY.includes(variant.availability)
    )
  }
  if (product.requiresVariantSelection) return false
  return Number.isInteger(product.priceMinor) && ORDERABLE_AVAILABILITY.includes(product.availability)
}

function hasOrderableCommercialProduct(cfg: CatalogConfig) {
  return cfg.products.some((p) =>
    p.variants.length ? p.variants.some((v) => isCommerciallyOrderable(p, v, cfg)) : isCommerciallyOrderable(p, null, cfg),
  )
}

export function resolveMode(cfg: CatalogConfig = config): ModeResolution {
  const requested = cfg.mode
  const issues: string[] = []
  if (requested === 'whatsapp') {
    if (cfg.catalogStatus !== 'verified') issues.push('catalogStatus no es "verified".')
    const hasPhone = normalizePhone(cfg.whatsappNumber) || cfg.locations.some((l) => normalizePhone(l.whatsappNumber))
    if (!hasPhone) issues.push('No hay un número de WhatsApp válido con código de país.')
    if (!hasVerifiedCurrency(cfg)) issues.push('Falta moneda confirmada.')
    if (!hasOrderableCommercialProduct(cfg)) issues.push('No hay productos comerciales, públicos y verificados con precio y disponibilidad confirmados.')
    return { requested, effective: issues.length ? 'demo' : 'whatsapp', issues }
  }
  if (requested === 'online') {
    // No existe integración de pago en este proyecto: el modo online nunca se activa desde el frontend.
    issues.push('El pago online requiere proveedor, servidor y verificación reales; esta versión no incluye esa integración.')
    return { requested, effective: 'demo', issues }
  }
  if (requested !== 'demo') issues.push(`Modo desconocido "${requested}".`)
  return { requested, effective: 'demo', issues }
}

export const modeInfo = resolveMode(config)
export const MODE: Mode = modeInfo.effective
export const IS_DEMO = MODE === 'demo'

/** Productos visibles: en demo se muestran muestras; en operación real solo públicos, comerciales y verificados. */
export function visibleProducts(cfg: CatalogConfig = config, mode: Mode = MODE): Product[] {
  if (mode === 'demo') {
    return cfg.products.filter((p) => p.visibility !== 'hidden').slice(0, Math.max(1, cfg.display.demoProductLimit))
  }
  return cfg.products.filter((p) => p.visibility === 'public' && p.kind === 'commercial' && p.verificationStatus === 'verified')
}

export const PRODUCTS = visibleProducts()

/* ---------------------------------------------------------- precios/estado */

/** Precio efectivo: el de la variante si hay variante (precio completo, no suma); null = desconocido. */
export function effectivePriceMinor(product: Product, variant: Variant | null): number | null {
  const value = variant ? variant.priceMinor : product.priceMinor
  return Number.isInteger(value) ? (value as number) : null
}

export function formatMinor(minor: number | null, cfg: CatalogConfig = config): string {
  if (minor === null || !hasVerifiedCurrency(cfg)) return cfg.display.unknownPriceText
  const digits = cfg.currencyMinorUnitDigits as number
  if (cfg.priceLabel) return `${cfg.priceLabel} ${(minor / 10 ** digits).toFixed(digits)}`
  try {
    return new Intl.NumberFormat('es-VE', {
      style: 'currency',
      currency: cfg.currency as string,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(minor / 10 ** digits)
  } catch {
    return cfg.display.unknownPriceText
  }
}

/** Texto de precio para una tarjeta: rango solo si todos los precios son conocidos. */
export function productPriceLabel(product: Product, cfg: CatalogConfig = config): string {
  if (!product.variants.length) return formatMinor(effectivePriceMinor(product, null), cfg)
  const prices = product.variants.map((v) => effectivePriceMinor(product, v))
  if (prices.some((p) => p === null)) return cfg.display.unknownPriceText
  const known = prices as number[]
  const min = Math.min(...known)
  const max = Math.max(...known)
  return min === max ? formatMinor(min, cfg) : `${formatMinor(min, cfg)} – ${formatMinor(max, cfg)}`
}

export function availabilityLabel(a: Availability, cfg: CatalogConfig = config): string {
  switch (a) {
    case 'in_stock':
      return 'Disponible'
    case 'out_of_stock':
      return 'Agotado'
    case 'preorder':
      return 'Por encargo'
    default:
      return cfg.display.unknownAvailabilityText
  }
}

export function productAvailability(product: Product): Availability {
  if (!product.variants.length) return product.availability
  const list = product.variants.map((v) => v.availability)
  if (list.includes('in_stock')) return 'in_stock'
  if (list.includes('preorder')) return 'preorder'
  if (list.every((a) => a === 'out_of_stock')) return 'out_of_stock'
  return 'unknown'
}

export function presentationLabel(product: Product): string {
  if (!product.variants.length) return product.size ?? 'Presentación única'
  const n = product.variants.length
  if (product.variantLabel) {
    const label = `${n} ${product.variantLabel.toLowerCase()}${/[aeiou]$/i.test(product.variantLabel) ? 's' : 'es'}`
    return product.size ? `${label} · ${product.size}` : label
  }
  return product.kind === 'design_placeholder' ? `${n} presentaciones de muestra` : `${n} presentaciones`
}

/** Nombre del grupo de variantes para formularios («Sabor», «Presentación»…). */
export const variantGroupLabel = (product: Product) => product.variantLabel ?? 'Presentación'

/** «un sabor», «una presentación»… para mensajes como «Elige un sabor». */
export function variantChoiceNoun(product: Product) {
  const l = variantGroupLabel(product).toLowerCase()
  return /[oe]r?$|ño$/.test(l) && !l.endsWith('ión') ? `un ${l}` : `una ${l}`
}

export const isSample = (p: Product) => p.kind === 'design_placeholder'
export const addButtonText = (p: Product) => (isSample(p) ? 'Añadir muestra' : 'Añadir')
export function addAriaLabel(p: Product) {
  if (isSample(p)) return `Añadir ${p.name} a tu selección de muestra`
  return IS_DEMO ? `Añadir ${p.name} a tu selección (demostración)` : `Añadir ${p.name}`
}
/** Etiqueta visible sobre el producto: «Muestra de diseño» o la etiqueta de la marca. */
export const productTag = (p: Product) => (isSample(p) ? 'Muestra de diseño' : p.badge ?? null)

/** Se puede añadir al carrito según el modo. En demo, todo lo que no esté agotado (son muestras). */
export type AddBlock = 'needs_variant' | 'out_of_stock' | 'not_orderable'

/**
 * Validación ÚNICA para añadir (hero, catálogo, ficha y controlador del carrito).
 * null = se puede añadir. En demo, «unknown» se permite como muestra; en operación real
 * solo se admite lo que tiene precio, moneda y disponibilidad confirmados.
 */
export function addBlockReason(product: Product, variant: Variant | null, mode: Mode = MODE): AddBlock | null {
  if (product.requiresVariantSelection && product.variants.length > 0 && !variant) return 'needs_variant'
  const a = variant ? variant.availability : product.availability
  if (a === 'out_of_stock') return 'out_of_stock'
  if (mode !== 'demo' && !isCommerciallyOrderable(product, variant)) return 'not_orderable'
  return null
}

export function canAdd(product: Product, variant: Variant | null, mode: Mode = MODE): boolean {
  return addBlockReason(product, variant, mode) === null
}

/** Texto para explicar por qué no se puede añadir. */
export function addBlockMessage(reason: AddBlock, product: Product, variant: Variant | null): string {
  const label = variant ? `${product.name} · ${variant.name}` : product.name
  switch (reason) {
    case 'needs_variant':
      return `Elige ${variantChoiceNoun(product)} de ${product.name} antes de añadir.`
    case 'out_of_stock':
      return variant ? `${variant.name} está agotado. Elige otra opción.` : `${label} está agotado.`
    case 'not_orderable':
      return `${label} no se puede pedir por ahora: falta confirmar precio o disponibilidad.`
  }
}

/** Límite de cantidad: demoQuantityMax solo en demo; en operación, el límite confirmado. */
export const REAL_QUANTITY_SANITY_MAX = 99
export function maxQuantityFor(product: Product, variant: Variant | null, mode: Mode = MODE, cfg: CatalogConfig = config) {
  if (mode === 'demo') return Math.max(1, cfg.display.demoQuantityMax)
  const confirmed = variant?.maxQuantity ?? product.maxQuantity
  return Number.isInteger(confirmed) && (confirmed as number) > 0 ? (confirmed as number) : REAL_QUANTITY_SANITY_MAX
}

export function findProduct(id: string) {
  return PRODUCTS.find((p) => p.id === id) ?? null
}

export function findVariant(product: Product, variantId: string | null) {
  if (!variantId) return null
  return product.variants.find((v) => v.id === variantId) ?? null
}

/* --------------------------------------------------------------- WhatsApp */

export interface OrderLineSummary {
  name: string
  variantName: string | null
  quantity: number
  lineMinor: number | null
}

export function buildWhatsAppMessage(
  lines: OrderLineSummary[],
  opts: { locationName?: string | null; deliveryMode?: string | null; note?: string | null },
  cfg: CatalogConfig = config,
): string {
  const out: string[] = [`Hola ${cfg.brand.name}, quiero solicitar este pedido:`, '']
  for (const l of lines) {
    const variant = l.variantName ? ` (${l.variantName})` : ''
    out.push(`• ${l.quantity} × ${l.name}${variant} — ${formatMinor(l.lineMinor, cfg)}`)
  }
  out.push('')
  const allKnown = lines.every((l) => l.lineMinor !== null)
  const subtotal = allKnown ? lines.reduce((s, l) => s + (l.lineMinor as number), 0) : null
  out.push(`Subtotal conocido: ${subtotal === null ? cfg.display.unknownPriceText : formatMinor(subtotal, cfg)}`)
  if (opts.locationName) out.push(`Sede: ${opts.locationName}`)
  if (opts.deliveryMode) out.push(`Modalidad: ${opts.deliveryMode}`)
  if (cfg.delivery.feeStatus !== 'confirmed') out.push(cfg.display.unknownDeliveryText + '.')
  if (opts.note?.trim()) out.push(`Nota: ${opts.note.trim()}`)
  out.push('', 'Quedo atento/a a la confirmación.')
  return out.join('\n')
}

export function buildWhatsAppUrl(phone: string | null | undefined, message: string): string | null {
  const digits = normalizePhone(phone)
  if (!digits) return null
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
}
