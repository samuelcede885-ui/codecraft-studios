# Pruebas de QA (Playwright)

Se corren contra el sitio exportado tal como se publica en GitHub Pages:

```bash
STATIC_EXPORT=true NEXT_PUBLIC_BASE_PATH=/codecraft-studios npm run build
mkdir -p /tmp/srv && rm -rf /tmp/srv/codecraft-studios && cp -r out /tmp/srv/codecraft-studios
node scripts/qa/serve.mjs /tmp/srv 4300 &   # Range + gzip, como GitHub Pages
```

| Script | Qué comprueba |
|---|---|
| `crawl.mjs` | Consola, promesas rechazadas, 404, enlaces internos rotos, ids duplicados, anidación, nombres accesibles y etiquetas en las 8 páginas. |
| `functional.mjs` | Sin intro de marca (scroll libre desde el inicio), intro 3D (pin, video, fundido, reversible), menús, filtros, vista previa, showreel, servicios, planes (también con teclado), formulario de cotización, videos, anclas y recarga. |
| `responsive.mjs` | 320, 375, 390, 430, 768, 1024, 1440 y 1920 px: desbordes, textos cortados, elementos tapados, objetivos táctiles < 24 px y letra < 11 px; guarda capturas en `qa-shots/`. |
| `leaks.mjs` | Escuchas de `window`/`document`, memoria y lienzos antes y después de repetir interacciones (usa `npm run dev`, `BASE=http://localhost:3000/`). |
| `capture.mjs` | Capturas de cada sección y de las fases de la intro 3D en los 8 anchos (`OUT`, `WIDTHS`, `PHASES`). |
| `autoplay-retry.mjs` | Autoplay bloqueado hasta un gesto (iPhone en ahorro de energía): el reintento respeta si el video debe correr. |

```bash
node scripts/qa/functional.mjs          # BASE=http://localhost:4300/codecraft-studios/ por defecto
```

Si Playwright está instalado de forma global, indicar su módulo: `PLAYWRIGHT_MODULE=$(npm root -g)/playwright/index.mjs`.

No usar `python3 -m http.server`: no admite Range (los saltos de tiempo de los videos fallan) ni gzip (Lighthouse penaliza mucho más que en Pages).
