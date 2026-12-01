# Fary Labs — Rediseño premium y corrección de errores

Rama: `fix/premium-experience-v2` (sale de `fix/full-site-quality-audit`, commit `5823f5f`).
Sin fusionar con `main` ni publicar: queda a la espera de aprobación.

Línea base "antes": el sitio publicado (commit `e65f1f5`). Ojo: parte de la mejora frente a esa
base viene de la auditoría anterior (`5823f5f`, ver `BUG_REPORT.md`), sobre la que se construye esta rama;
se indica en cada punto.

No se tocaron precios, servicios, proyectos reales ni la identidad corporativa (logo solo desde
`brandPaths.ts`, paleta, Lato/Inter). No se eliminó ninguna funcionalidad: la intro de marca se retiró
porque así se pidió.

---

## 1. Errores confirmados y cómo se corrigieron

| # | Error (reproducido) | Corrección |
|---|---|---|
| 1 | Dos intros seguidas: la intro de marca (logo animado, con bloqueo del scroll y botón "Saltar intro") y después la intro 3D. | Intro de marca eliminada (`Intro.tsx`, `intro.css`, su script en línea y el bloqueo del scroll de Lenis). Lo primero que se ve es la laptop. Ya no hay "Saltar intro" ni nada que bloquee el scroll. |
| 2 | El video del hero seguía reproduciéndose (con su costo de CPU y red) mucho después de terminar la intro, fuera de pantalla: la pantalla 3D quedaba "encendida" al 100 % del recorrido. | La pantalla 3D se apaga al fundirse con el hero (`p ≥ 0,48 && !revealed`) y el reinicio a cero va en un evento propio (`fary:intro3d-closed`). Prueba: "Intro 3D: al final se funde…". |
| 3 | Dos videos del portafolio sonando a la vez: el destacado seguía mientras corría el preview de una tarjeta, la vista previa o el showreel. | `src/lib/media.ts` (`claimPlayback` / `releasePlayback`): el video que empieza reclama la reproducción y los demás ceden; el destacado vuelve cuando el otro termina. Prueba: "Portafolio: al ver un preview solo suena ese video". |
| 4 | Contador del preview en "00:00" mientras el video aún no tiene duración (o es infinita). | Solo se muestra cuando la duración es finita (`data-timed`); antes, vacío. Prueba: "el contador muestra el tiempo restante (no 00:00)". |
| 5 | En móvil se precargaba el póster horizontal de la intro, que el `<picture>` no usa: la imagen LCP real (vertical) competía con una descarga inútil. | Precarga por orientación (`media`), igual que el `<picture>`. |
| 6 | Recursos fuera de pantalla compitiendo con la primera imagen: render del hero (100 KB), póster del video del hero (63 KB) y póster del destacado (57 KB), todos varias pantallas más abajo. | Se piden al acercarse (`IntersectionObserver`, margen de 1,5 pantallas) o al cargar la escena 3D, que los fuerza antes del fundido. Con menos movimiento o sin intro, se cargan de inmediato. |
| 7 | La laptop 3D anterior: aluminio azulado con el HDRI de estudio, logo gris y plano, reflejo blanco duro en el vidrio, teclado de bloque, sin puertos ni pies. Al aterrizar, la laptop 3D y la del hero eran objetos distintos (marco CSS). | Modelo reconstruido (§2). El hero usa ahora un render fijo de la misma laptop 3D, así que el aterrizaje es exacto y es literalmente la misma laptop. |
| 8 | Hero recargado: etiquetas, logo fantasma, animación de salida, varios mensajes y dos indicadores de scroll. | Hero con un solo mensaje ("Transformamos ideas en productos digitales."), un botón, la laptop y un pie de foto sincronizado con el video. Un único indicador "Desliza" en la intro. |
| 9 | Inconsistencias visuales: títulos del proceso y del formulario en mayúsculas forzadas, con otro peso; el eyebrow del destacado con estilo propio; el encabezado no se adaptaba en Planes (fondo oscuro). | Mismo estilo en todos los títulos (frase, Lato 800), eyebrow común, cabecera en modo oscuro también sobre `#planes`. |

Falsos positivos de las pruebas, descartados con pruebas aparte (documentados para no repetirlos):
el servidor `python3 -m http.server` no admite Range (los saltos de tiempo del video fallaban) ni gzip
(Lighthouse daba 7,8 s de LCP en móvil). Se añadió `scripts/qa/serve.mjs`, que se comporta como GitHub Pages.

## 2. La laptop 3D

- **Modelo** (`scripts/build-laptop-glb.mjs`, medidas en `src/components/intro3d/dimensions.ts`):
  - aluminio con cantos redondeados y normales suavizadas por pliegue;
  - junta entre carcasa superior e inferior;
  - teclado con teclas individuales redondeadas (flechas en T invertida), rejillas de altavoz, trackpad, pies, USB-C y jack;
  - bisagra real: la tapa gira sobre su eje;
  - en la tapa, marco, vidrio, pantalla 16:9 y cámara;
  - isotipo negro metálico brillante desde `brandPaths.ts`, sin texto ni imágenes rasterizadas.
- **Optimización:** `gltf-transform weld + meshopt`. Ocupa 370 KB (164 KB con gzip), frente a 81 KB del modelo anterior: tiene mucho más detalle (teclas individuales). Se carga solo en la primera interacción o con el navegador libre.
- **Materiales PBR:**
  - aluminio gris espacial (metalness 1, rugosidad 0,34, clearcoat leve);
  - vidrio con clearcoat;
  - capa de reflejo aditiva y suave sobre la pantalla;
  - trackpad satinado;
  - logo pulido.
- **Luz:** estudio fotográfico generado en código (cenital, principal, relleno, contraluz y rebote bajo como cajas de luz HDR) y filtrado con PMREM, con NeutralToneMapping. Sin archivos HDRI de terceros, así que no hay licencias que cuidar. La sombra de contacto se renderiza en cada pose y se desenfoca en dos pasadas.
- **Animación:** una sola timeline GSAP con ScrollTrigger (pin, scrub 0,7), reversible y sin rebotes ni destellos.

  | Tramo | Qué pasa |
  |---|---|
  | 0–15 % | Cerrada, centrada, con el isotipo. |
  | 15–45 % | Giro lateral. |
  | 45–70 % | Apertura por la bisagra mientras la cámara baja. La pantalla reproduce el mismo `<video>` del hero (VideoTexture) en cuanto la tapa se abre. |
  | 70–90 % | De frente, con Bunzo Burgers. |
  | 90–100 % | Acercamiento hasta quedar exactamente sobre la pantalla del hero, medida en el DOM, con campo de visión constante y desplazamiento de vista. Después, el fundido. |

  En vertical (móvil) la laptop cerrada se presenta girada 90° para llenar la pantalla y termina de frente.
- **Rendimiento:**
  - render bajo demanda (solo cuando cambia la pose o hay un fotograma nuevo del video, con `requestVideoFrameCallback`);
  - DPR limitado según el equipo (en móvil 1,6, o 1,25 con ≤ 4 núcleos);
  - sombra más pequeña en móvil;
  - shaders precompilados (`compileAsync` cuando hay `KHR_parallel_shader_compile`).
- **Alternativas:** con menos movimiento, ahorro de datos, < 3 GB de memoria, sin WebGL, si la escena falla o se pierde el contexto, no hay intro y el hero (la misma laptop) es lo primero. Un script en el `<head>` lo decide antes del primer pintado, así que no hay parpadeo.

## 3. Archivos modificados

**Nuevos**
- `src/components/hero/HeroCaption.tsx`, `src/components/intro3d/dimensions.ts`, `src/lib/media.ts`.
- `src/data/heroDevice.json`, `src/data/introPoster.json`.
- `public/intro3d/laptop-front.webp`, `laptop-front-1600.webp`, `poster-closed-portrait.webp`.
- `public/projects/bunzo/hero-hd.mp4|webm` (1280 px, solo en pantallas ≥ 900 px).
- `scripts/qa/capture.mjs`, `scripts/qa/serve.mjs`.
- `docs/redesign/*.webp` (comparativas), `REDESIGN_REPORT.md`.

**Reescritos**
- `scripts/build-laptop-glb.mjs`, `scripts/capture-intro3d.mjs`.
- `src/components/intro3d/scene.ts`, `LaptopIntro.tsx`.
- `src/components/hero/HeroExperience.tsx`, `HeroLaptop.tsx`, `heroStarter.ts`.
- `src/styles/hero.css`, `intro3d.css`.
- `public/intro3d/laptop.glb`, `poster-closed.webp`.

**Editados**
- `src/app/layout.tsx`, `page.tsx`, `globals.css`.
- `Header.tsx`, `SmoothScroll.tsx`, `reel/RecordStage.tsx`.
- `portfolio/FeaturedProject.tsx`, `ProjectCard.tsx`, `ProjectPreviewDialog.tsx`, `showreel/InspirationShowreel.tsx`.
- `styles/base.css`, `sections.css`, `form.css`.
- `scripts/qa/functional.mjs`, `responsive.mjs`, `autoplay-retry.mjs`, `README.md`.
- `CLAUDE.md`.

**Eliminados**
- `src/components/Intro.tsx`, `hero/LaptopFrame.tsx`, `hero/HeroStage.tsx`.
- `src/styles/intro.css`, `laptop.css`, `story.css`.
- `public/intro3d/poster-open.webp`.

## 4. Antes y después

Capturas reales (Playwright + Chromium, WebGL por software) a 1440 y 390 px. La fila de arriba es el sitio publicado y la de abajo, esta rama.

- Fases de la intro (0, 10, 30, 50, 60, 80, 95 y 100 %): `docs/redesign/fases-1440.webp`, `docs/redesign/fases-390.webp`
- Secciones (hero, destacado, portafolio, "¿Qué quieres construir?", servicios, planes, proceso, cierre, formulario, pie): `docs/redesign/secciones-1440.webp`, `docs/redesign/secciones-390.webp`

Las 144 capturas de los 8 anchos (8 fases + 10 secciones por ancho) se regeneran con
`node scripts/qa/capture.mjs`. Se revisaron una por una a 320, 390, 768, 1024, 1440 y 1920.

## 5. Rendimiento (Lighthouse 12, mediana de 3, mismo servidor con gzip)

| | Rendimiento | LCP | TBT | Speed Index | Accesibilidad | Buenas prácticas | SEO |
|---|---|---|---|---|---|---|---|
| Móvil, antes (`e65f1f5`) | 53 | 4,1 s | 3 280 ms | 5,5 s | 93 | 100 | 100 |
| **Móvil, después** | **92** | 3,3 s | 70 ms | 1,6 s | **100** | 100 | 100 |
| Escritorio, antes | 69 | 0,9 s | 810 ms | 2,0 s | 93 | 100 | 100 |
| **Escritorio, después** | **100** | 0,7 s | 0 ms | 0,5 s | **100** | 100 | 100 |

- Las tres ejecuciones de móvil dieron 90, 92 y 94. En escritorio, las tres dieron 100.
- El gran salto de TBT (Three.js ya no se carga al inicio) y la accesibilidad 93 → 100 vienen de la auditoría (`5823f5f`).
- De esta rama son el LCP móvil (≈ 3,9 s → 3,3 s: precarga por orientación y recursos diferidos) y el resto, al quitar la intro de marca.
- Medido en local, con la simulación de Lighthouse (4G lento, CPU ×4). No se usó ningún truco para engañar a la métrica: no se ocultó contenido ni se retrasó el LCP real. El LCP observado sin limitación fue de 130 ms.
- Fugas (`leaks.mjs`): un solo lienzo WebGL y 7,5 MB de memoria tras repetir interacciones; las escuchas no crecen.
- 60 FPS: el render es bajo demanda y la timeline solo interpola números. No se pudo medir con GPU real en este entorno (WebGL por software); ver §7.

## 6. Pruebas funcionales

Sitio exportado tal como se publica (`/codecraft-studios`), servido con `scripts/qa/serve.mjs`.

- `functional.mjs`: **55/55**, sin errores de consola. Cubre:
  - que no hay intro de marca y el scroll está libre;
  - la intro 3D: pin, video al abrirse la tapa, fundido con el video en marcha, reversible con pausa y vuelta a 0, y la retirada al perder el contexto WebGL;
  - el hero: titular, etiqueta de concepto, menos movimiento y pie de foto sincronizado con el tiempo del video;
  - filtros con contadores, vistas previas, un solo video a la vez, contador ≠ 00:00 y showreel;
  - servicios, pestañas de planes con teclado, formulario con validación y WhatsApp;
  - anclas, recarga arriba y nota de concepto.
- `responsive.mjs` en 320, 375, 390, 430, 768, 1024, 1440 y 1920: 0 desbordes horizontales, 0 textos diminutos y 0 objetivos táctiles pequeños. Solo quedan las dos excepciones esperadas: "Saltar al contenido" sin foco y el botón de un panel de servicios cerrado (`inert`).
- `crawl.mjs`: sin errores de consola ni 404 salvo el de la página `/no-existe/` (intencional, es la prueba de la 404).
- Comprobación de carga diferida: el render y el póster del hero están listos antes del fundido, en escritorio y en móvil, y de inmediato con menos movimiento.

## 7. Pendientes y límites conocidos

- **Safari / iPhone no probado.** No hay WebKit en este entorno y no se puede instalar otro navegador. Hay salvaguardas: MP4 H.264 primero, `playsInline`, reintento de autoplay con el primer gesto, `svh` y la alternativa sin WebGL. Conviene probarlo en un iPhone real antes de publicar.
- **WebGL por software** en las pruebas: los FPS y el aspecto final del material deben confirmarse en un equipo con GPU.
- El modelo pesa más que el anterior (164 KB frente a 81 KB con gzip) por el detalle del teclado. No afecta a la carga inicial.
- **Gramercy** (concepto) muestra un producto con nombre de marca real ("Birkenstock Boston") en su pantalla. Está etiquetado como concepto, pero conviene sustituirlo por un nombre ficticio.
- `npm audit` sigue señalando avisos de Next.js 15; actualizar en una tarea aparte.
- El Instagram del estudio sigue sin definirse, así que no se enlaza.

## 8. Cómo revertir

- Descartar todo el rediseño: no fusionar la rama. `main` y el sitio publicado no se tocaron.
- Si ya se fusionó: `git revert <commit del rediseño>` (es un único commit sobre `5823f5f`).
- Volver a la auditoría sin el rediseño: `git checkout fix/full-site-quality-audit`, o `git reset --hard 5823f5f` en una rama propia.
- Recuperar solo la laptop anterior: `git checkout 5823f5f -- public/intro3d scripts/build-laptop-glb.mjs src/components/intro3d`, aunque el hero nuevo depende del render (`laptop-front*.webp`), así que lo recomendable es revertir el commit completo.
