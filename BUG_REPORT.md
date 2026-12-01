# Auditoría de calidad — Fary Labs (codecraft-studios)

- **Rama:** `fix/full-site-quality-audit`, creada desde `add-cinematic-hero-banners-skill` (commit `e65f1f5`). No se mezcló con `main`.
- **Fecha:** 1 de diciembre de 2026.
- **Entorno de prueba:** el sitio exportado tal como se publica en GitHub Pages (`STATIC_EXPORT=true`, `/codecraft-studios`), servido en local.
  - Navegador: Chromium (Playwright) y Lighthouse 12.
  - **Limitación:** WebGL corre por software (SwiftShader). Ver la sección [Limitaciones](#limitaciones).
- **Pruebas reproducibles:** `scripts/qa/` (cómo usarlas en `scripts/qa/README.md`).

## Resumen

| | Antes (`e65f1f5`) | Después |
|---|---|---|
| Lighthouse móvil: rendimiento | 38 | **70** |
| Lighthouse escritorio: rendimiento | 65 | **93** |
| Accesibilidad (Lighthouse, portada) | 93 | **100** |
| Buenas prácticas / SEO | 100 / 100 | 100 / 100 |
| Total Blocking Time móvil | 3089 ms | **57 ms** |
| Total Blocking Time escritorio | 722 ms | **0 ms** |
| Peso de la portada (carga inicial) | 2863 KB | **1210 KB** |
| Modelo 3D (`laptop.glb`) | 438 KB | **178 KB** |
| CLS | 0,000 | 0,000 |
| LCP móvil (simulado, 4G lenta) | 7,35 s | 7,21 s ¹ |
| Errores de consola / 404 / enlaces rotos (8 páginas, 35 enlaces) | 0 / 0 / 0 | 0 / 0 / 0 |
| Pruebas funcionales (51 casos) | fallan las de teclado ² | **51 de 51 pasan** ³ |
| Responsive: 8 anchos × 3 páginas | sin desbordes | sin desbordes |

Los valores de Lighthouse son la mediana de 3 corridas por preset.

¹ El LCP móvil simulado lo marca sobre todo la intro de marca (2,7 s, por diseño) y la hoja de estilos de 99 KB en 4G lenta. El LCP observado en local es de 80 a 135 ms. Ver O-1.

² Sobre el commit original fallan las pruebas de teclado (B-01, B-03, B-04). El resto pasa.

³ La prueba "reversible" de la intro 3D espera hasta 6 s a que la intro reaparezca, por el WebGL por software del entorno de prueba. Ver [Resultado de las pruebas](#resultado-de-las-pruebas).

Severidad: **Alta** afecta a muchos usuarios o al rendimiento de forma medible · **Media** afecta a un grupo (teclado, lector de pantalla, móvil) o a la robustez · **Baja** limpieza o caso poco frecuente · **Info** observación sin cambio.

---

## Errores corregidos

### B-01 · El contenido que aparece con el scroll no se podía alcanzar con el teclado — Media
- **Archivo:** `src/components/ScrollEffects.tsx:15` (antes) → `:17-34` (después).
- **Causa:** las apariciones usaban `autoAlpha: 0`, que pone `visibility: hidden`. Un elemento con `visibility: hidden` no se puede enfocar. Con Tab, la persona se saltaba los filtros, las tarjetas, los planes y los botones que aún no habían aparecido en pantalla.
- **Solución:** la aparición usa solo `opacity` (el elemento sigue siendo enfocable). Si algo recibe el foco antes de aparecer, se muestra al instante. La animación es la misma.
- **Evidencia:**
  - Antes: al intentar pulsar los 7 filtros recién llegados a la sección aparece "element is not visible", 7 de 7, con `visibility: hidden`.
  - Después: "Teclado: los filtros del portafolio se pueden enfocar aunque aún no hayan aparecido" y "Teclado: con Tab se llega a las pestañas de planes" ✔.

### B-02 · Pestañas de planes con ARIA inválido (`<ul role="tabpanel">`) — Media
- **Archivo:** `src/components/plans/PricingPlans.tsx:45` (antes) → `:61` (después).
- **Causa:** el rol `tabpanel` sobre un `<ul>` anula la semántica de lista: los `<li>` quedan huérfanos y el orden de encabezados se rompe.
- **Solución:** un `<div role="tabpanel">` envuelve el `<ul className="plans__grid">`. Las clases y el aspecto no cambian.
- **Evidencia:**
  - Antes: accesibilidad de Lighthouse 93, con fallos `aria-allowed-role`, `listitem` y `heading-order`.
  - Después: 100.

### B-03 · Las pestañas de planes no se manejaban con las flechas — Media
- **Archivo:** `src/components/plans/PricingPlans.tsx:27` (antes) → `:16` y `:51` (después).
- **Causa:** al `tablist` le faltaba el patrón de teclado de WAI-ARIA: navegación con flechas, Inicio/Fin y `tabIndex` itinerante.
- **Solución:** `onTabKey` mueve la selección y el foco con ←/→/Inicio/Fin, desde la pestaña enfocada. Solo la pestaña activa está en el orden de Tab.
- **Evidencia:**
  - Antes: "flecha derecha mueve el foco" ✘.
  - Después: "flecha derecha selecciona y enfoca la siguiente pestaña" ✔ y "Fin va a la última pestaña" ✔.

### B-04 · "Saltar al contenido" (y los enlaces internos) no movían el foco del teclado — Media
- **Archivo:** `src/app/layout.tsx:56` y `src/components/SmoothScroll.tsx` (después, `:16-30`), más `src/styles/base.css:112`.
- **Causa:** Lenis intercepta los clics en anclas (`#…`) para desplazar con suavidad. El navegador ya no mueve el foco, así que tras "Saltar al contenido" el foco volvía al `<body>`.
- **Solución:** cada enlace interno lleva el foco a su destino: le pone `tabindex="-1"` si hace falta y lo enfoca con `preventScroll`. Las secciones enfocadas así no muestran un contorno.
- **Evidencia:**
  - Antes: tras Enter en "Saltar al contenido", el foco queda en `BODY`.
  - Después: el foco queda en `contenido` (390 y 1440 px).

### B-05 · Three.js, el modelo 3D y el video se descargaban y ejecutaban en la carga inicial — Alta (rendimiento)
- **Archivo:** `src/components/intro3d/LaptopIntro.tsx:177-183` (antes) → `:195-213` (después).
- **Causa:** la escena 3D (Three.js ≈ 530 KB sin comprimir, el modelo y la compilación de shaders) se creaba 600 ms después de `load`, en plena carga. Bloqueaba el hilo principal durante segundos en móvil.
- **Solución:** la escena se carga con la primera interacción (rueda, toque, tecla o scroll) o cuando el navegador queda libre, 3,5 s después de cargar. Si la página abre ya desplazada, se carga de inmediato. Mientras tanto, el póster muestra exactamente el primer fotograma (la laptop cerrada vista desde arriba).
- **Evidencia:** TBT móvil 3089 → 57 ms y escritorio 722 → 0 ms. Rendimiento móvil 38 → 70 y escritorio 65 → 93.

### B-06 · El video del hero (660 KB) se descargaba completo al entrar, aunque está detrás de la intro 3D — Media (rendimiento)
- **Archivo:** `src/components/hero/HeroLaptop.tsx:37` (antes) → `:38` (después); `src/components/intro3d/LaptopIntro.tsx:56` (`warmUp`).
- **Causa:** `preload="auto"` venía de cuando el hero era lo primero que se veía.
- **Solución:** `preload="metadata"`. La intro 3D pide el video completo al cargar su escena (`warmUp`), antes de que la tapa se abra, así que sigue arrancando al instante.
- **Evidencia:**
  - Peso de la portada 2863 → 1210 KB (este cambio, junto con B-05 y B-08).
  - "El video arranca al abrirse la tapa" sigue pasando.

### B-07 · La precarga de alta prioridad apuntaba a una imagen que ya no es la primera en pantalla — Media (rendimiento)
- **Archivo:** `src/app/page.tsx:32` (antes) → `:33` (después).
- **Causa:** se precargaba el póster del hero. Desde la intro 3D, la imagen LCP es `intro3d/poster-closed.webp`, y las dos competían por el ancho de banda.
- **Solución:** la precarga con `fetchPriority: "high"` apunta al póster de la intro 3D.

### B-08 · Modelo 3D sin optimizar — Media (rendimiento)
- **Archivo:** `scripts/build-laptop-glb.mjs:242-252` y `public/intro3d/laptop.glb`.
- **Causa:** la geometría se exportaba sin índices y en `float32`.
- **Solución:**
  - Vértices soldados (`weld`).
  - Cuantización `KHR_mesh_quantization`: posiciones a 14 bits (≈ 0,02 mm) y normales a 10 bits.
  - Three.js la lee sin decodificador adicional.
  - El script lo aplica solo (`npx @gltf-transform/cli`).
- **Evidencia:**
  - 438 KB → 178 KB (−59 %).
  - Capturas de las fases cerrada, giro, abierta y de frente sin cambio visible.

### B-09 · Tirón al abrir o cerrar la laptop por compilar shaders a mitad del recorrido — Media (rendimiento)
- **Archivo:** `src/components/intro3d/scene.ts:172` (antes) → `:173` y `:373-386` (después).
- **Causa:**
  - La pantalla alternaba entre textura de video y de imagen. Three.js usa un shader distinto para cada una, y cada cambio compilaba uno nuevo.
  - El teclado, el marco y la pantalla se compilaban la primera vez que se veían, justo al abrirse la tapa.
- **Solución:**
  - La pantalla usa siempre la textura de video (su primer fotograma es el póster).
  - Todos los shaders se compilan al crear la escena, en paralelo donde el navegador lo permite (`KHR_parallel_shader_compile`).
  - Sin la comprobación síncrona de errores de shader en producción.
- **Evidencia:**
  - Antes: el perfil de CPU al volver a la intro mostraba `getProgramInfoLog`, es decir, compilación síncrona.
  - Después: desaparece.

### B-10 · Si WebGL fallaba o se perdía el contexto, la intro quedaba fija sin animación — Media (robustez)
- **Archivo:** `src/components/intro3d/LaptopIntro.tsx:161-176` (antes) → `:183-193` (después).
- **Causa:**
  - Un error al crear la escena (modelo que no llega, contexto WebGL que no se crea) era una promesa rechazada sin capturar.
  - La pérdida de contexto, frecuente en móviles al volver de segundo plano, dejaba el lienzo en blanco.
  - En ambos casos quedaba una sección fija de 2,6 pantallas sin animación.
- **Solución:** cualquiera de los dos casos pasa a la alternativa estática: imagen de la laptop abierta, sin pin, y el hero vuelve a reproducirse.
- **Evidencia:** prueba nueva "WebGL perdido: la intro pasa a imagen fija y libera el hero".

### B-11 · Reintento del autoplay: escuchas duplicadas y sin comprobar si el video debía correr — Baja
- **Archivo:** `src/components/hero/HeroExperience.tsx:50` y `:226` (antes) → `:50` y `:223-239` (después).
- **Causa:** cuando el navegador bloquea el autoplay (por ejemplo, iPhone en ahorro de energía), cada `play()` fallido añadía otro juego de 5 escuchas globales. El reintento llamaba a `v.play()` directamente, sin pasar por la lógica que decide si el video debe correr.
- **Solución:**
  - Un solo juego de escuchas por video (`WeakSet`).
  - El reintento pasa por `play()`, que comprueba el estado.
  - Se quitó `scroll` de los gestos, porque un scroll programático no es activación del usuario.
- **Evidencia:**
  - Escuchas de `window` con autoplay bloqueado: antes 8 → 13 (+5 por fallo); después, un solo juego.
  - `scripts/qa/autoplay-retry.mjs`: con la laptop cerrada no arranca y con la laptop abierta arranca al primer gesto.

### B-12 · Showreel: el arranque pendiente de un clip anterior no se cancelaba — Baja
- **Archivo:** `src/components/showreel/InspirationShowreel.tsx:82` (antes) → `:74-106` (después).
- **Causa:** si el paso cambiaba (o el showreel se cerraba) antes de que el clip cargara, la escucha `loadedmetadata` seguía registrada y luego lo reproducía oculto.
- **Solución:** la limpieza del efecto elimina esa escucha.

### B-13 · Parpadeo y LCP retrasado en lo que ya está en pantalla al cargar (fichas de proyecto) — Baja
- **Archivo:** `src/components/ScrollEffects.tsx:24` (antes) → `:17-20` (después).
- **Causa:** la imagen de portada de las fichas se pintaba con el HTML. Al hidratar, el script la ocultaba y luego la volvía a mostrar con la animación: pintado → oculto → animado.
- **Solución:** solo se ocultan para animar los elementos que todavía están por debajo de la pantalla al cargar. Los demás se quedan como se pintaron.
- **Evidencia:** retraso de render del LCP en `/proyectos/g-talent/` 4174 → 3820 ms (simulado).

### B-14 · CSS de las portadas (solo `/grabar`, que en producción da 404) dentro del CSS de todas las páginas — Baja
- **Archivo:** `src/app/globals.css:13` (antes) → `src/components/covers/Covers.tsx:2` (después).
- **Solución:** `covers.css` (8 KB) se importa solo donde se usa. Sale del CSS que bloquea el render en producción.

### B-15 · El logo de Gramercy de las pantallas de servicios se descargaba al entrar — Baja
- **Archivo:** `src/components/screens/Screens.tsx:43`.
- **Solución:** `loading="lazy"` y `decoding="async"`, como el resto de imágenes de esas pantallas.

### B-16 · Código muerto — Info
- `import type gsap` sin uso en `reel/RecordStage.tsx`, `reel/Reel.tsx` y `reel/screenMotion.ts`. El namespace es global.
- `HERO_DURATION` y `numberedStages` en `src/data/heroStages.ts`: exportados sin ningún uso.
- Verificado con `tsc --noUnusedLocals --noUnusedParameters`: 0 avisos después.

---

## Revisado sin errores

- **HTML:**
  - Sin ids duplicados.
  - Sin interactivos anidados.
  - Todas las imágenes con `alt`.
  - Botones y enlaces con nombre accesible.
  - `aria-*` y `label[for]` apuntan a ids que existen.
  - Un solo `h1` por página.
  - `lang="es"`.
  - Las anclas internas tienen destino.
- **Consola, promesas, 404 y enlaces:** cero errores en las 8 páginas. 35 enlaces internos responden 200, y los externos son los esperados (WhatsApp, correo, GABA, Fariseos League).
- **Fugas:**
  - Escuchas de `window` y `document` idénticas antes y después de recorrer la intro 3 veces, redimensionar y abrir/cerrar la vista previa (modo dev, con el doble montaje de React).
  - Memoria estable (12,2 → 13,1 MB) y un solo lienzo.
  - Sin avisos de hidratación.
- **GSAP / ScrollTrigger:**
  - Todos los `ScrollTrigger` se crean dentro de `gsap.matchMedia()`/`useGSAP` o se matan en la limpieza.
  - El pin de la intro usa `pinSpacing: false` sobre una sección que ya tiene su alto, así que no desplaza los demás disparadores.
  - Lenis está sincronizado con el ticker de GSAP.
- **Intro de marca:** el scroll queda bloqueado mientras se ve (rueda y gesto táctil), se libera al terminar y Escape la omite.

## Resultado de las pruebas

**Pruebas funcionales** (`scripts/qa/functional.mjs`, sobre el build final): 51 de 51 pasan, sin errores de consola.
- Cubren:
  - Intro de marca y desbloqueo.
  - Intro 3D: pin, video, fundido y reversible.
  - Pérdida de WebGL.
  - Menús de escritorio y móvil.
  - Los 7 filtros, la vista previa y "Quiero una página como esta".
  - "¿Qué quieres construir?".
  - Showreel.
  - Servicios.
  - Planes, con ratón y con teclado.
  - El formulario: validación, correo inválido y envío a WhatsApp con la solicitud completa.
  - Videos, fichas, nota de concepto, contacto, entrada con `?proyecto=…#cotizacion` y recarga a mitad de página.
- Sobre "Intro 3D: reversible": al volver a subir, el primer fotograma tarda ~1,8 s en este entorno. El trazado muestra que es `GLES2::ReadPixels`, la lectura de píxeles que Chromium hace solo con WebGL por software (SwiftShader). No pasa por el código del sitio. Por eso la prueba espera hasta 6 s a que la intro vuelva a opacidad 1. **Hay que confirmarlo en un dispositivo con GPU.**
- La prueba del showreel espera 0,8 s después de un salto de scroll programático, porque ScrollTrigger suelta el pin de la intro en el fotograma siguiente. Con scroll real no ocurre.

**Responsive** (`scripts/qa/responsive.mjs`): 320, 375, 390, 430, 768, 1024, 1440 y 1920 px × portada, ficha de cliente y ficha de concepto.
- 0 desbordes horizontales.
- 0 elementos fuera de pantalla.
- 0 objetivos táctiles menores de 24 px.
- 0 textos menores de 11 px.
- 0 elementos tapados. Las dos excepciones son esperadas: el enlace "Saltar al contenido" mientras no tiene foco, y el botón de un panel de servicios cerrado (`inert`).
- Intro 3D verificada en 320, 390, 820, 1024, 1440 y 1920 px: la laptop aterriza sobre la del hero sin doble imagen.

**Comprobaciones:**
- `npm run typecheck`: sin errores.
- `next build` con exportación estática: sin errores ni avisos.

## Observaciones sin cambios (requieren decisión)

- **O-1 · LCP móvil (simulado).** Lo marcan la intro de marca (fondo negro de 2,7 s, por diseño) y el CSS de 99 KB que bloquea el render en 4G lenta. En local, LCP y FCP son de 80 a 135 ms. Opciones, si se quiere bajar:
  - Acortar u omitir la intro de marca cuando la intro 3D está presente (ahora se ven las dos seguidas).
  - Separar el CSS crítico.
- **O-2 · Seguridad de dependencias.** `npm audit` marca `next@15.5.4` (avisos críticos y altos). Todos afectan al servidor de Next: Server Actions, middleware, optimizador de imágenes y RSC en servidor. **El sitio se publica como exportación estática en GitHub Pages, sin servidor, así que no le aplican.** Aun así, conviene actualizar Next cuando se pueda. No lo hice porque es un cambio de versión que debe aprobarse y probarse aparte.
- **O-3 · Archivos en `public/` que no se usan.** No se descargan, pero ocupan espacio en el repositorio y en la publicación: `projects/bunzo/full.mp4|webm` (5,1 MB) y `projects/gramercy/hero.mp4|webm`. Son salidas de los scripts de grabación. No los borré.
- **O-4 · ESLint.** El proyecto no tiene configuración (`next lint` pide crearla), así que no se pudo correr. La revisión estática se hizo con TypeScript estricto, más `--noUnusedLocals` y `--noUnusedParameters`.
- **O-5 · Formulario de Google ("Fary Labs — Formulario de captación").** No está enlazado en la web y no se puede probar desde aquí. Lo que se probó es el formulario de cotización del sitio, que es el que capta los proyectos y envía la solicitud por WhatsApp.

## Limitaciones

- WebGL corre por software (SwiftShader). Los tiempos de fotograma de la intro 3D y el caso de O-1 y "reversible" hay que confirmarlos en un teléfono y una computadora reales.
- Lighthouse simula una red y una CPU móviles lentas. Las cifras sirven para comparar antes y después, no como medida absoluta.
- **INP:** Lighthouse en modo navegación no mide INP, porque no hay interacciones reales. El indicador equivalente, TBT, bajó de 3089 a 57 ms en móvil. Los manejadores de clic medidos (filtros, pestañas, formulario) responden en un fotograma.
