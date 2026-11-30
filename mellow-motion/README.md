# Mellow · presentación de la propuesta web (Fary Labs)

Pieza de **32 s, 1080 × 1920, 30 fps (960 fotogramas)** para presentar en privado al dueño de Mellow la propuesta de página web. Se ve sin sonido.

Se construye con HTML, CSS y una única línea de tiempo de GSAP, y se exporta fotograma a fotograma con Playwright (Chromium) y FFmpeg. No usa servicios de vídeo de pago ni recursos comprados.

## Qué hay en la carpeta
| Ruta | Para qué |
|---|---|
| `index.html`, `styles.css` | Escenario fijo 1080 × 1920 y controles de vista previa, que quedan fuera del encuadre |
| `src/config.js` | **Configuración central**: textos en pantalla, colores, tipografías, recursos y tiempos de escena |
| `src/main.js` | Escenas `s1`–`s7` (funciones `build` y `buildTimeline`), línea de tiempo maestra y `renderFrame(frame)` |
| `src/captures.js` | Medidas de los elementos de las capturas (generado por `capture-web.cjs`) |
| `assets/captures/` | Capturas reales de la web: portada de escritorio, página móvil y recorrido Elige → Añade → Revisa |
| `assets/products/` | Copias de los 5 recortes WebP de la web |
| `assets/fonts/` | Fraunces y DM Sans (OFL), copiadas localmente |
| `vendor/gsap.min.js` | GSAP 3 local, sin depender de CDN |
| `scripts/` | `serve.cjs` (servidor local), `capture-web.cjs` (capturas), `render.cjs` (exportación) |
| `renders/` | `MELLOW_Presentacion_FaryLabs_1080x1920.mp4` y la portada `MELLOW_Presentacion_FaryLabs_portada.png` |

## Requisitos
- Node 18 o superior.
- Playwright con Chromium: `npm install`, y después `npx playwright install chromium` si aún no lo tienes.
- FFmpeg con libx264 en el PATH.

## Abrir la vista previa
```bash
npm run preview        # http://localhost:4321/
```
- Botones: Reproducir/Pausar, Reiniciar y barra para recorrer los fotogramas.
- Teclado: espacio reproduce o pausa; ← y → avanzan un fotograma; con Mayús, un segundo.
- `?frame=420` abre directamente en ese fotograma.

Se recomienda el servidor, porque algunos navegadores bloquean las fuentes locales si se abre `index.html` con doble clic.

## Editar
- **Textos, colores y tiempos de escena:** en `src/config.js`. Los titulares se definen por líneas para controlar el corte; el cuerpo se ajusta solo entre 76 y 110 px.
- **Movimientos:** en `buildTimeline()` de `src/main.js`, separados por escena con comentarios. Cada tween tiene un instante absoluto en segundos.
- **Capturas nuevas de la web:** con la web compilada y servida en la raíz del repositorio, ejecuta `npm run capture`.
  ```bash
  npm run build && npx vite preview   # en la raíz del repo, sirve la web en :4173
  ```
  Las capturas se toman con «movimiento reducido» para obtener estados en reposo y reproducibles. El recorrido Pavlova · Dulce de leche se ejecuta de verdad en la web; no se reconstruye.

## Exportar
```bash
npm run stills     # fotogramas sueltos de control en renders/stills/
npm run render     # MP4 + portada en renders/
```
- `render.cjs` espera a que estén cargadas las fuentes y las imágenes.
- Llama a `renderFrame(n)` para cada fotograma, de 0 a 959, y envía cada imagen a FFmpeg.
- Parámetros de codificación: `libx264 -crf 17 -pix_fmt yuv420p -r 30 -movflags +faststart`.
- Fuerza un fotograma clave al empezar el tramo quieto (`lastMotionAt`), para que los dos últimos segundos queden idénticos bit a bit.
- En este entorno tarda unos 70 s.

**Determinismo.** Cada fotograma es una función del número de fotograma, sin temporizadores, red, animaciones CSS ni azar. Se comprobó que el fotograma 420 sale idéntico (mismo MD5) por tres órdenes de renderizado distintos.

## Estado de la entrega
- **Código entregado:** el proyecto completo de esta carpeta.
- **Vista previa comprobada:** reproducir, pausar, reiniciar y recorrer funcionan, sin errores de consola.
- **Vídeo exportado y verificado** con ffprobe y un análisis de los fotogramas decodificados:
  - H.264 High, 1080 × 1920, yuv420p, 30 fps, 960 fotogramas, 32,000 s, faststart.
  - Sin fotogramas negros.
  - De 30 a 32 s, todos los fotogramas son idénticos.

## Pendiente
- **Referencia:** no se recibió el vídeo de referencia ni `MELLOW_Referencia_Motion.png`. El ritmo y la estructura siguen la descripción escrita del encargo (titular → dispositivo → acercamiento → pausa → demostración → cierre). Conviene revisarlo con la referencia a la vista.
- **Logo:** no hay archivo original de Mellow. Se usa el nombre «MELLOW» en texto, igual que la web, como identificación provisional. Fary Labs aparece solo en texto.
- **Audio:** no se aportó ninguna pista autorizada; la versión es silenciosa.
- **Carrusel en pantalla:** la portada dentro de los dispositivos es una captura fiel en reposo, no una grabación del carrusel en movimiento.
- **Lectura en teléfono:** se revisó a escala de teléfono (360 px de ancho), no en un teléfono real.
