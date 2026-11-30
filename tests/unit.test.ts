/**
 * Pruebas unitarias de reglas de carrito y disponibilidad.
 * Ejecutar: npm run test:unit  (empaqueta con esbuild y ejecuta con Node).
 * Usa objetos de prueba aislados: no modifica catalog.config.json.
 */
import { planAdd, lineAttention, cartReducer, type CartState } from '../src/lib/cart'
import { addBlockReason, PRODUCTS, type Product, type Variant } from '../src/lib/catalog'

let fails = 0
const ok = (name: string, cond: boolean, extra = '') => {
  if (!cond) fails++
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`)
}
const empty: CartState = { lines: [], locationId: null }
const withQty = (id: string, q: number, v: string | null = null): CartState => ({ lines: [{ productId: id, variantId: v, quantity: q }], locationId: null })

// Carrito: planes de añadido (catálogo real, modo demo, máximo 10)
let o = planAdd(withQty('chocolate', 10), 'chocolate', null, 1)
ok('10 + 1 → at_limit, 0 added', o.status === 'at_limit' && o.added === 0 && o.quantity === 10)
o = planAdd(withQty('chocolate', 9), 'chocolate', null, 3)
ok('9 + 3 → partial, 1 added', o.status === 'partial' && o.added === 1 && o.quantity === 10)
o = planAdd(empty, 'pavlova', null, 1)
ok('Pavlova without flavor → blocked needs_variant', o.status === 'blocked' && o.reason === 'needs_variant')
o = planAdd(empty, 'pavlova', 'nutella', 2)
ok('Pavlova Nutella × 2 → added 2', o.status === 'added' && o.added === 2)
let s = empty
for (let i = 0; i < 15; i++) s = cartReducer(s, { type: 'add', productId: 'tiramisu', variantId: null, quantity: 1 })
ok('Reducer: 15 sequential adds clamp at 10', s.lines.length === 1 && s.lines[0].quantity === 10)
s = cartReducer(empty, { type: 'add', productId: 'pavlova', variantId: null, quantity: 1 })
ok('Reducer guard: Pavlova without flavor not added', s.lines.length === 0)
s = cartReducer(cartReducer(empty, { type: 'add', productId: 'pavlova', variantId: 'nutella', quantity: 1 }), { type: 'add', productId: 'pavlova', variantId: 'dulce-de-leche', quantity: 1 })
ok('Different flavors → separate lines', s.lines.length === 2)

// Disponibilidad y sedes (objetos de prueba)
const base = PRODUCTS.find((p) => p.id === 'chocolate') as Product
const prod = (over: Partial<Product>): Product => ({ ...base, ...over })
const soldVariant: Variant = { id: 'x', name: 'X', priceMinor: 4000, availability: 'out_of_stock', verificationStatus: 'verified', maxQuantity: null }
ok('Sold-out variant blocks (demo)', addBlockReason(prod({ variants: [soldVariant], requiresVariantSelection: true }), soldVariant, 'demo') === 'out_of_stock')
ok('Unknown availability allowed in demo', addBlockReason(prod({ availability: 'unknown' }), null, 'demo') === null)
ok('Unknown availability NOT orderable outside demo', addBlockReason(prod({ availability: 'unknown' }), null, 'whatsapp') === 'not_orderable')

const loc = (availability: 'unknown' | 'in_stock' | 'out_of_stock', quantity: number | null = null) =>
  prod({ availability: 'in_stock', stockByLocation: [{ locationId: 'ccs', availability, quantity }] })
ok('Location: no record → attention', lineAttention(prod({ stockByLocation: [{ locationId: 'mcbo', availability: 'in_stock' }] }), null, 1, 'ccs', 'demo') !== null)
ok('Location: out_of_stock → attention', /Agotado en la sede/.test(lineAttention(loc('out_of_stock'), null, 1, 'ccs', 'demo') ?? ''))
ok('Location: unknown ≠ in_stock outside demo', /por confirmar en la sede/.test(lineAttention(loc('unknown'), null, 1, 'ccs', 'whatsapp') ?? ''))
ok('Location: verified quantity enforced', /Solo hay 2/.test(lineAttention(loc('in_stock', 2), null, 3, 'ccs', 'demo') ?? ''))
ok('Location: in stock within quantity → ok (demo)', lineAttention(loc('in_stock', 5), null, 3, 'ccs', 'demo') === null)
ok('Variant-specific location record wins', lineAttention(
  prod({ stockByLocation: [{ locationId: 'ccs', availability: 'in_stock' }, { locationId: 'ccs', variantId: 'x', availability: 'out_of_stock' }], variants: [{ ...soldVariant, availability: 'in_stock' }] }),
  { ...soldVariant, availability: 'in_stock' }, 1, 'ccs', 'demo') === 'Agotado en la sede elegida.')
ok('Global unknown outside demo needs attention', lineAttention(prod({ availability: 'unknown' }), null, 1, null, 'whatsapp') !== null)

console.log(fails ? `\n${fails} FAIL` : '\nall unit tests passed')
if (fails) process.exit(1)
