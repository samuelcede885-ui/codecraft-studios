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
    - Un clic o toque en las flechas no la detiene: tras un cambio manual espera 1,5 s extra y sigue.
    - Se pausa mientras haya interacción: foco de teclado en los controles, ratón sobre el bloque de información, gesto mantenido o un sabor elegido sin añadir.
    - El botón de pausa la detiene hasta pulsar «Reanudar», aunque se abra y cierre una ficha.
    - Con `prefers-reduced-motion` no avanza sola; flechas, arrastre y selección siguen funcionando.
    - Solo se anuncian a lectores de pantalla los cambios manuales.
- **Orden:** el de `products` en la configuración. Chocolate va primero.
- **Pausa automática.** El movimiento se detiene fuera de viewport, con la pestaña oculta, con la ficha o el carrito abiertos, o cuando lo pausa el usuario.
- **`prefers-reduced-motion`.** Sin flotación ni desplazamientos; el cambio de producto es un fundido corto.
- **Diálogos.** Ficha y carrito usan `<dialog>` nativo con `showModal()`: foco atrapado, Escape, fondo inerte y retorno del foco al botón que lo abrió.
- **Modos.** `resolveMode()` valida la configuración y, si el modo pedido no es válido, cae a demo y lo avisa en consola.
  - **WhatsApp** exige `catalogStatus: "verified"`, un teléfono `+código…`, moneda y al menos un producto `commercial` + `public` + `verified` con precio y disponibilidad.
  - **Online** nunca se activa: no hay servidor ni proveedor de pago.
- **Placeholders.** Volúmenes neutros rotulados «MUESTRA · FOTO PENDIENTE». No representan envases reales.
- **Logo.** «MELLOW» en texto plano con tracking, como identificación temporal. No es el logo oficial.
- **Secciones omitidas.** La FAQ (`faq: []`) no se renderiza. La sección editorial aparece solo con foto (`editorial-texture` en `ready`) y `editorial.body` aprobados. El pie solo enlaza a Instagram.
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

## Pruebas
Requieren Playwright con Chromium.
```bash
npm run build && npm run test:fixture      # build normal + copia de prueba con stock agotado (.fixture/)
npx vite preview --port 4173 &             # build normal
npx vite preview --outDir .fixture/dist --port 4174 &
npm run test:unit                          # reglas de carrito, variantes y sedes
npm run test:audit                         # reproducción de la auditoría + pruebas adicionales
npm run test:e2e                           # regresión general (anchos, teclado, carrito) + autoavance
```
Detalle de las correcciones de la auditoría: [`docs/AUDITORIA_CORRECCIONES.md`](docs/AUDITORIA_CORRECCIONES.md).
