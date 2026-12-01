# Mellow · presentación de la propuesta web (Fary Labs)

Pieza de **40 s, 1080 × 1920, 30 fps (1200 fotogramas)** para presentar en privado al dueño de Mellow la propuesta de página web. Se ve sin sonido.

Se construye con HTML, CSS y una única línea de tiempo de GSAP, y se exporta fotograma a fotograma con Playwright (Chromium) y FFmpeg. No usa servicios de vídeo de pago ni recursos comprados.

## Estructura
| Tiempo | Escena (código) | Contenido |
|---|---|---|
| 0–3 s | `s1` | «Mellow, en digital.» · «Propuesta web · Fary Labs.» |
| 3–8 s | `s2` | Laptop con la portada real y acercamiento hasta el Chocolate |
| 8–12 s | `s3` | «Cada sabor, su momento.»: Chocolate, Lemon Pie y Pavlova |
| 12–17 s | `s4` | «Elige. / Añade. / Revisa.»: recorrido real con Pavlova · Dulce de leche |
| 17–21 s | `s5` | «La esencia de Mellow, en cada detalle.» sobre borgoña |
| **21–28 s** | **`s6` · computadora** | Laptop sola con «Mellow, en cada pantalla.», que se retira. Acercamiento, recorrido real hasta el catálogo (pausa en el titular y en las tarjetas) y ficha real de Tiramisú |
| **28–35 s** | **`s7` · celular** | Teléfono solo y grande (≈ 76 % de la altura útil), con la portada móvil real. Recorrido con pausas (Chocolate, Lemon Pie, Magnolia) y ficha real de Magnolia |
| 35–40 s | `s8` | Cierre aprobado: «MELLOW», «¿La vemos en acción?», «Propuesta web para Mellow · Fary Labs.». Quieto de 38 a 40 s |

## Qué hay en la carpeta
| Ruta | Para qué |
|---|---|
| `index.html`, `styles.css` | Escenario fijo 1080 × 1920 y controles de vista previa, que quedan fuera del encuadre |
| `src/config.js` | **Configuración central**: textos, colores, tipografías, recursos y tiempos de escena |
| `src/main.js` | Escenas `s1`–`s8` (`build` y `buildTimeline`), línea de tiempo maestra y `renderFrame(frame)` |
| `src/captures.js`, `src/tour.js` | Medidas de las capturas: cajas de elementos, paradas del recorrido y botones (generados) |
| `assets/captures/` | Capturas reales de la web: portada, recorrido de compra y páginas completas de escritorio y móvil, con su cabecera fija y la ficha abierta |
| `assets/products/` | Copias de los 5 recortes WebP de la web |
| `assets/fonts/` | Fraunces y DM Sans (OFL), copiadas localmente con su licencia |
| `vendor/gsap.min.js` | GSAP 3 local, sin depender de CDN |
| `scripts/` | `serve.cjs` (servidor local), `capture-web.cjs` y `capture-tour.cjs` (capturas), `render.cjs` (exportación) |
| `renders/` | `MELLOW_Presentacion_FaryLabs_1080x1920.mp4` y la portada `MELLOW_Presentacion_FaryLabs_portada.png` |

## Requisitos
- Node 18 o superior.
- Playwright con Chromium: `npm install`, y después `npx playwright install chromium` si aún no lo tienes.
- FFmpeg con libx264 en el PATH.

## Abrir la vista previa
```bash
npm run preview        # http://localhost:4321/
```
- Botones: Reproducir/Pausar, Reiniciar y barra para recorrer los 1200 fotogramas.
- Teclado: espacio reproduce o pausa; ← y → avanzan un fotograma; con Mayús, un segundo.
- `?frame=760` abre directamente en ese fotograma.

## Editar
- **Textos, colores y tiempos:** en `src/config.js`.
- **Movimientos:** en `buildTimeline()` de `src/main.js`, separados por escena. Cada tween tiene su instante absoluto en segundos.
- **Recorridos de escritorio y móvil:**
  - La página real se desplaza dentro de la pantalla con la variable CSS `--s` (px CSS de la web).
  - La cabecera real se superpone arriba porque en la web es «sticky».
  - Se comprobó contra una captura real en la posición final: coinciden, con una diferencia media inferior a 0,5/255.
- **Capturas nuevas:** con la web compilada y servida en la raíz del repositorio (`npm run build && npx vite preview`), ejecuta:
  ```bash
  npm run capture        # portada y recorrido de compra
  npm run capture:tour   # páginas completas, cabecera y fichas (escritorio y móvil)
  ```
  Se captura con «movimiento reducido» para obtener estados en reposo y reproducibles. Las interacciones (abrir fichas, elegir sabor, añadir) se ejecutan de verdad en la web.

## Exportar
```bash
npm run stills     # fotogramas sueltos de control en renders/stills/
npm run render     # MP4 + portada en renders/  (≈ 100 s en este entorno)
```
- `render.cjs` espera a que estén cargadas las fuentes y las imágenes, llama a `renderFrame(n)` para cada fotograma de 0 a 1199 y los envía a FFmpeg.
- Parámetros de codificación: `libx264 -crf 17 -pix_fmt yuv420p -r 30 -movflags +faststart`.
- Fuerza un fotograma clave al empezar el tramo quieto (`lastMotionAt`), para que de 38 a 40 s los fotogramas sean idénticos bit a bit.

**Determinismo.** Chromium se lanza con raster por software (`--disable-gpu --disable-partial-raster --disable-gpu-compositing`). Además, en modo exportación el escenario reconstruye sus capas en cada fotograma, porque si no Chromium reutiliza la rasterización del fotograma anterior durante los escalados. Se comprobó que 16 fotogramas repartidos por toda la pieza salen idénticos (mismo MD5) por tres caminos distintos.

## Estado de la entrega
- **Código entregado:** el proyecto completo de esta carpeta.
- **Vista previa comprobada:** reproducir, pausar, reiniciar y recorrer los 1200 fotogramas funcionan, sin errores.
- **Vídeo exportado y verificado** con ffprobe y un análisis de los fotogramas decodificados:
  - H.264 High, 1080 × 1920 reales, yuv420p, 30 fps, 1200 fotogramas, 40,000 s, faststart.
  - Sin fotogramas negros. De 38 a 40 s, todos los fotogramas son idénticos.
  - 0–21 s igual a la versión aprobada: diferencia media máxima 0,73/255, por antialiasing.
  - El cierre coincide con el aprobado a partir de su barrido; el fotograma final es idéntico.

## Pendiente
- **Referencia:** no se recibió el vídeo de referencia ni `MELLOW_Referencia_Motion.png`.
- **Logo:** no hay archivo original de Mellow. Se usa «MELLOW» en texto, igual que la web. Fary Labs aparece solo en texto.
- **Audio:** no se aportó ninguna pista autorizada; la versión es silenciosa.
- **Carrusel en pantalla:** la portada dentro de los dispositivos es una captura fiel en reposo, no el carrusel en movimiento. El desplazamiento del recorrido sí reproduce la página real.
- **Lectura en teléfono:** se revisó a escala de teléfono (360 px), no en un teléfono real.
