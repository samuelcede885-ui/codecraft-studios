# MELLOW · propuesta web (v0.1, modo demostración)

Web editorial para los Cake Boxes de MELLOW (@mellow.vzla), con un hero de productos flotantes con profundidad, un catálogo, una ficha de producto y un carrito.
Stack: **React 18 + TypeScript + Vite 5 + CSS + GSAP 3** (no usa 3D ni WebGL).

```bash
npm install
npm run dev       # desarrollo → http://localhost:5173
npm run build     # typecheck + build en dist/
npm run preview   # sirve dist/ → http://localhost:4173
```
El build usa `base: './'`, así que `dist/` se puede servir desde cualquier carpeta.

## Estructura
| Ruta | Contenido |
|---|---|
| `src/data/catalog.config.json` | **Fuente única** de modo, textos del hero, productos, sedes, entrega, FAQ, contactos |
| `src/data/assets.manifest.json` | Inventario de imágenes; solo se usa `actualPath` con `status: "ready"` |
| `src/styles/brand.tokens.css` | Tokens del kit (paleta, tipos, espacios, movimiento) |
| `src/lib/catalog.ts` | Tipos, validación de modo, precios (`null` ⇒ «Por confirmar»), mensaje y URL de WhatsApp |
| `src/lib/cart.ts` | Reducer del carrito, persistencia validada (solo ids, variante, cantidad, sede) |
| `src/components/Hero.tsx` | Escena GSAP: activo, vecinos, extremos, disco con arco `textPath`, panel estable |
| `docs/kit/` | Kit original: brief, referencias, criterios de validación |

## Decisiones de implementación
- **Hero.** El estado activo es único. «Añadir» lee el producto activo en el momento del clic, así que una transición no cambia lo que se añade.
- **Wrappers.** La posición y la flotación usan wrappers separados para que sus transforms no se pisen.
- **Respaldo sin GSAP.** Si GSAP falla, CSS coloca los productos según `data-offset`.
- **Interacción.**
  - Arrastre horizontal. El scroll vertical sigue siendo nativo (`touch-action: pan-y`).
  - Botones anterior/siguiente y un botón visible para pausar o reanudar.
  - **Reproducción automática:** cada Cake Box pasa cada 4,5 s (`autoplayIntervalMs`; se activa con `desktopAutoplay` y `mobileAutoplay`). Una barra pistacho marca el tiempo.
    - Tocar las flechas o arrastrar no la detiene: solo reinicia la cuenta, con 1,5 s extra antes del siguiente cambio.
    - Solo el botón de pausa la detiene, y vuelve con «Reanudar».
    - Con movimiento reducido también avanza, pero con un fundido en lugar del desplazamiento.
    - Durante la reproducción no se anuncia cada cambio a lectores de pantalla.
- **Orden:** el de `products` en la configuración. Chocolate va primero.
- **Pausa automática.** El movimiento se detiene fuera de viewport, con la pestaña oculta, con la ficha o el carrito abiertos, o cuando lo pausa el usuario.
- **`prefers-reduced-motion`.** Sin flotación ni desplazamientos; el cambio de producto es un fundido corto.
- **Diálogos.** Ficha y carrito usan `<dialog>` nativo con `showModal()`: foco atrapado, Escape, fondo inerte y retorno del foco al botón que lo abrió.
- **Modos.** `resolveMode()` valida la configuración y, si el modo pedido no es válido, cae a demo y lo avisa en consola.
  - **WhatsApp** exige `catalogStatus: "verified"`, un teléfono `+código…`, moneda y al menos un producto `commercial` + `public` + `verified` con precio y disponibilidad.
  - **Online** nunca se activa: no hay servidor ni proveedor de pago.
- **Placeholders.** Volúmenes neutros rotulados «MUESTRA · FOTO PENDIENTE». No representan envases reales.
- **Logo.** «MELLOW» en texto plano con tracking, como identificación temporal. No es el logo oficial.
- **Secciones omitidas.** La FAQ (`faq: []`) no se renderiza. La sección editorial solo aparece en demo, con el hueco de foto identificado. El pie solo enlaza a Instagram.
- **Metadatos.** Sin datos estructurados de producto ni de precio, y `noindex` mientras sea demo.

## Pendiente para pasar de demo a pedidos reales
**Identidad**
- [ ] Logo original en SVG: `public/assets/brand/mellow-logo.svg`, isotipo y favicon.
- [ ] Fuentes oficiales, si existen. Fraunces y DM Sans son una propuesta.

**Imágenes**
- [x] Recortes con transparencia de los 5 Cake Boxes en `public/assets/products/product-0N-hero.webp`, sacados de capturas de la tienda (1170 px).
- [ ] Sustituirlos por las fotos originales en alta (PNG/WebP con alfa, 1400–1800 px) con el mismo nombre de archivo.
- [ ] Foto editorial de textura (1600×1000) y de empaque (1400×1400), más el texto editorial aprobado.
- [ ] Imagen social de 1200×630.

**Catálogo** (`catalog.config.json`)
- [x] Lemon Pie, Tiramisú, Chocolate, Magnolia y Pavlova (Dulce de leche / Nutella) con nombres, descripciones, medidas y precios tal como aparecen en mellowccs.shoppi.vip.
- [ ] Confirmar que «REF» equivale a USD de referencia (la tienda muestra «+$5.00» para Nutella).
- [ ] Medidas de Lemon Pie y Pavlova, disponibilidad, porciones, alérgenos y conservación.
- [ ] Fecha y hora de entrega: la tienda las pide al añadir; esta web todavía no.
- [ ] `catalogStatus: "verified"` cuando lo anterior esté confirmado.

**Operación**
- [ ] Sedes activas (Caracas / Barquisimeto / Maracaibo solo se observaron en la captura), con `stockByLocation` si la disponibilidad cambia por sede.
- [ ] Número de WhatsApp en formato `+58…`, general o por sede.
- [ ] Modalidades de entrega, cobertura, tarifa y anticipación.
- [ ] Contactos y políticas reales (entregas, privacidad, términos).
- [ ] FAQ con respuestas confirmadas.

**Activación**
- [ ] Cambiar `"mode": "whatsapp"`. Si la validación falla, la web sigue en demo y la consola dice por qué.
- [ ] Probar un pedido de principio a fin.
- [ ] Pago online: requiere proveedor y backend que validen precio, stock y total, más confirmación verificada del servidor. No está incluido.

## Verificación
Las comprobaciones se hicieron con Playwright/Chromium contra el build. El detalle está en la descripción del commit.
