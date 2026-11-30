# MELLOW: correcciones de la auditoría de bloopers

Fecha: 30 de noviembre de 2026 · Rama: `fix/mellow-bloopers`
Base: el proyecto fuente original (React + TypeScript + Vite), no el bundle del ZIP.

## Cómo se verificó
- Cada hallazgo se reprodujo primero en el build anterior con `tests/audit-repro.cjs` (Playwright + Chromium). Después se repitió la misma prueba con el código corregido.
- Los casos de stock agotado usan una copia aislada (`npm run test:fixture`) con Magnolia y Pavlova · Nutella agotadas. `src/data/catalog.config.json` no se modificó: Nutella sigue disponible y los precios siguen en REF 40.00 / 45.00.
- No se envió ningún mensaje ni se abrió WhatsApp: el modo sigue en `demo` y `whatsappNumber` en `null`.

## Resultado por hallazgo

| # | Hallazgo | Antes (reproducido) | Después |
|---|---|---|---|
| 1 | Foto de la ficha forzada a cuadrado | caja 1,00 vs. foto 1,81, `object-fit: fill` | caja 1,81 = foto 1,81, `contain`. El sustituto conserva el cuadrado |
| 2 | Autoavance con movimiento reducido | Chocolate → Tiramisú en 10 s | Sin cambio en 10 s. Flechas y arrastre siguen funcionando |
| 3a | Sabor elegido en el hero | Pavlova → Chocolate en 7 s | Se mantiene hasta añadir o navegar |
| 3b | Foco de teclado en una flecha | cambia en 7 s | Se mantiene mientras el foco de teclado siga en los controles |
| 3c | Arrastre sostenido | cambia con el gesto mantenido | Se mantiene. Un swipe = un salto; un gesto cancelado limpia el estado y reanuda |
| 3d | Puntero sobre el bloque de información | cambia | Se mantiene mientras el ratón esté sobre el bloque |
| 4 | Anuncio de cambios manuales | `aria-live="off"` | Región `polite` que solo se actualiza en cambios manuales |
| 5A | 10 + 1 | «añadido» con el contador en 10 | «ya tiene el máximo de 10… No se añadió nada.» |
| 5B | 9 + 3 | «añadido» (entró 1) | «Solo se añadió 1 de 3: … llegó al máximo de 10» |
| 5D | Pulsaciones rápidas | n/d | 15 clics seguidos → 1 línea con 10 |
| 6 | Variante agotada (hero) | botón habilitado; se añadió Nutella agotada | Botón deshabilitado con el texto «Nutella está agotado». El reducer también la rechaza |
| 6 | Variante agotada (ficha) | radio elegible, sin explicación | Radio deshabilitado con la etiqueta «Agotado» |
| 6 | Producto agotado (catálogo) | n/d | Deshabilitado; un clic forzado no añade nada |
| 7 | Error de carga de imagen | 2 `<img>` rotas | Volumen sustituto «IMAGEN · NO DISPONIBLE», alt «Chocolate: imagen no disponible», 1 sola petición (sin bucle) |
| 8 | Textos internos editoriales | «Fotografía de textura pendiente», «texture.webp»… | La sección no se renderiza hasta tener foto y texto aprobados, así que tampoco queda hueco |
| 9 | `lang` | sin `<html lang>` en la versión de un solo archivo (el build normal ya lo tenía) | `lang="es"` en el HTML y fijado también en tiempo de ejecución |
| 9 | Cerrar la ficha al desplazar | botón en y = −446 en un viewport de 500 px | Siempre visible (y = 28): solo se desplaza el cuerpo de la ficha |
| 9 | «Seguir explorando» | foco en el botón del carrito | Foco en `#catalogo`, que se desplaza hasta arriba |
| 10 | Disponibilidad por sede | `unknown` en una sede no marcaba atención | `lineAttention()`: sin registro, agotado, `unknown` fuera de demo o cantidad verificada superada → atención. Se revalida justo antes de enviar |

## Decisiones
- **El clic en una flecha no pausa el carrusel.** El cliente pidió que «pase sin tener que tocar la flechita». Solo pausan el foco *de teclado* (`:focus-visible`), el ratón sobre el bloque de información, un gesto mantenido y un sabor elegido sin añadir. Con el ratón sobre las tortas (no sobre el bloque) sigue avanzando.
- **Movimiento reducido.** Respetando la preferencia, el carrusel no avanza solo y no hay botón de pausa, porque no hay nada que pausar. Quien tenga «Reducir movimiento» activado en su teléfono verá el carrusel quieto.
- **El aviso describe el resultado real.** El controlador (`App.tsx`) calcula primero `planAdd()`, una función pura. Luego despacha solo las unidades que caben y muestra el aviso correspondiente. Una copia síncrona del carrito evita errores con pulsaciones rápidas.
- **Una sola validación.** `addBlockReason()` se usa en el hero, el catálogo, la ficha, el reducer y la revalidación del carrito.

## Pruebas ejecutadas (todas en verde)
- `npm run build`: TypeScript y Vite sin errores.
- `npm run test:unit`: 17 pruebas de carrito, límites, variantes y disponibilidad por sede.
- `npm run test:audit`:
  - 17 reproducciones de la auditoría.
  - 18 pruebas adicionales: pausa manual que persiste tras cerrar una ficha, clic en la flecha, swipe y gesto cancelado, pulsaciones rápidas, agotados en hero, catálogo y ficha, error de imagen, consola.
- `npm run test:e2e`:
  - 54 pruebas de regresión, entre ellas anchos de 360, 390, 768, 1024 y 1440 px, 1280×600, 844×390 (horizontal), teclado, persistencia y carrito vacío.
  - 10 de autoavance.

Para repetirlas: `npm run build && npm run test:fixture`; servir `npx vite preview --port 4173` y `npx vite preview --outDir .fixture/dist --port 4174`; después ejecutar los tres scripts de prueba.

## Pendiente
- Probar en Safari/iOS y Firefox reales. Solo se probó en Chromium.
- Pruebas con lectores de pantalla reales (VoiceOver/NVDA). Se verificaron los atributos y anuncios, no la experiencia auditiva.
- Disponibilidad por sede: queda preparada, pero no hay sedes configuradas (`locations: []`). Se comprobó con objetos de prueba unitarios, no con sedes reales.
- La sección editorial vuelve a aparecer al añadir `editorial.body` y un recurso `editorial-texture` con `status: "ready"`.
