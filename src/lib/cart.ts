/**
 * Carrito: solo guarda ids, variante, cantidad y sede. Precios y disponibilidad
 * se leen SIEMPRE del catálogo actual. Nada personal se persiste.
 */
import {
  config,
  effectivePriceMinor,
  findProduct,
  findVariant,
  maxQuantityFor,
  type Product,
  type Variant,
} from './catalog'

export interface CartLine {
  productId: string
  variantId: string | null
  quantity: number
}

export interface CartState {
  lines: CartLine[]
  locationId: string | null
}

export type CartAction =
  | { type: 'add'; productId: string; variantId: string | null; quantity: number }
  | { type: 'set'; key: string; quantity: number }
  | { type: 'remove'; key: string }
  | { type: 'clear' }
  | { type: 'location'; locationId: string | null }

export const lineKey = (productId: string, variantId: string | null) => `${productId}::${variantId ?? ''}`

function clampFor(productId: string, variantId: string | null, q: number) {
  const product = findProduct(productId)
  if (!product) return 0
  const max = maxQuantityFor(product, findVariant(product, variantId))
  return Math.max(0, Math.min(max, Math.floor(q)))
}

export function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case 'add': {
      const key = lineKey(action.productId, action.variantId)
      const existing = state.lines.find((l) => lineKey(l.productId, l.variantId) === key)
      if (existing) {
        const quantity = clampFor(action.productId, action.variantId, existing.quantity + action.quantity)
        return { ...state, lines: state.lines.map((l) => (l === existing ? { ...l, quantity } : l)) }
      }
      const quantity = clampFor(action.productId, action.variantId, action.quantity)
      if (quantity < 1) return state
      return { ...state, lines: [...state.lines, { productId: action.productId, variantId: action.variantId, quantity }] }
    }
    case 'set': {
      const lines = state.lines
        .map((l) => (lineKey(l.productId, l.variantId) === action.key ? { ...l, quantity: clampFor(l.productId, l.variantId, action.quantity) } : l))
        .filter((l) => l.quantity > 0)
      return { ...state, lines }
    }
    case 'remove':
      return { ...state, lines: state.lines.filter((l) => lineKey(l.productId, l.variantId) !== action.key) }
    case 'clear':
      return { ...state, lines: [] }
    case 'location':
      // Se conserva la selección: la revalidación se muestra en el carrito, no se borra nada.
      return { ...state, locationId: action.locationId }
  }
}

/* --------------------------------------------------------------- persistencia */

const STORAGE_KEY = 'mellow.selection.v1'

export interface LoadResult {
  state: CartState
  /** Número de líneas guardadas que no se pudieron recuperar. */
  dropped: number
}

export function loadCart(): LoadResult {
  const empty: CartState = { lines: [], locationId: null }
  let raw: string | null = null
  try {
    raw = window.localStorage.getItem(STORAGE_KEY)
  } catch {
    return { state: empty, dropped: 0 }
  }
  if (!raw) return { state: empty, dropped: 0 }
  try {
    const data = JSON.parse(raw) as unknown
    if (!data || typeof data !== 'object' || (data as { v?: unknown }).v !== 1) return { state: empty, dropped: 0 }
    const rawLines = (data as { lines?: unknown }).lines
    const list = Array.isArray(rawLines) ? rawLines : []
    const lines: CartLine[] = []
    let dropped = 0
    for (const item of list) {
      const ok =
        item &&
        typeof item === 'object' &&
        typeof (item as CartLine).productId === 'string' &&
        ((item as CartLine).variantId === null || typeof (item as CartLine).variantId === 'string') &&
        Number.isInteger((item as CartLine).quantity) &&
        (item as CartLine).quantity > 0
      if (!ok) {
        dropped++
        continue
      }
      const { productId, variantId, quantity } = item as CartLine
      const product = findProduct(productId)
      const variant = product ? findVariant(product, variantId) : null
      const variantOk = product && (variantId === null ? !product.requiresVariantSelection : !!variant)
      if (!product || !variantOk) {
        dropped++
        continue
      }
      const key = lineKey(productId, variantId)
      if (lines.some((l) => lineKey(l.productId, l.variantId) === key)) continue
      lines.push({ productId, variantId, quantity: Math.min(quantity, maxQuantityFor(product, variant)) })
    }
    const loc = (data as { locationId?: unknown }).locationId
    const locationId = typeof loc === 'string' && config.locations.some((l) => l.id === loc) ? loc : null
    return { state: { lines, locationId }, dropped }
  } catch {
    return { state: empty, dropped: 1 }
  }
}

export function saveCart(state: CartState) {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        v: 1,
        lines: state.lines.map(({ productId, variantId, quantity }) => ({ productId, variantId, quantity })),
        locationId: state.locationId,
      }),
    )
  } catch {
    /* almacenamiento no disponible: el carrito sigue funcionando en memoria */
  }
}

/* ------------------------------------------------------------ líneas resueltas */

export interface ResolvedLine {
  key: string
  line: CartLine
  product: Product
  variant: Variant | null
  unitMinor: number | null
  lineMinor: number | null
  max: number
  /** Motivo de revisión (p. ej. no confirmado en la sede elegida). */
  attention: string | null
}

export function resolveLines(state: CartState): ResolvedLine[] {
  const out: ResolvedLine[] = []
  for (const line of state.lines) {
    const product = findProduct(line.productId)
    if (!product) continue
    const variant = findVariant(product, line.variantId)
    const unitMinor = effectivePriceMinor(product, variant)
    let attention: string | null = null
    if (state.locationId && product.stockByLocation.length) {
      const stock = product.stockByLocation.find((s) => s.locationId === state.locationId)
      if (!stock) attention = 'No está confirmado en la sede elegida.'
      else if (stock.availability === 'out_of_stock') attention = 'Agotado en la sede elegida.'
    }
    const a = variant ? variant.availability : product.availability
    if (!attention && a === 'out_of_stock') attention = 'Agotado actualmente.'
    out.push({
      key: lineKey(line.productId, line.variantId),
      line,
      product,
      variant,
      unitMinor,
      lineMinor: unitMinor === null ? null : unitMinor * line.quantity,
      max: maxQuantityFor(product, variant),
      attention,
    })
  }
  return out
}

export function cartCount(state: CartState) {
  return state.lines.reduce((s, l) => s + l.quantity, 0)
}
