/**
 * Configuración central de la pieza. Textos, colores, recursos y tiempos se editan aquí.
 * Tiempos en segundos sobre la línea de tiempo maestra (30 fps · 40 s · 1200 fotogramas).
 * Solo las cadenas de `text` aparecen en pantalla; todo lo demás es dirección de animación.
 */
window.MELLOW_MOTION = {
  stage: { width: 1080, height: 1920, fps: 30, duration: 40 },
  // Márgenes de composición (no son medidas oficiales de ninguna plataforma).
  safe: { x: 84, top: 140, bottom: 200 },

  colors: {
    burgundy: '#380C1E',
    ivory: '#FEF9EE',
    cream: '#F8EACE',
    pistachio: '#B3BA4E',
    plum: '#4D1634',
    device: '#2A1A20', // marco de los dispositivos (neutro cálido oscuro)
  },

  fonts: {
    display: 'MotionFraunces', // Fraunces (propuesta tipográfica de la web)
    body: 'MotionDMSans', // DM Sans (propuesta tipográfica de la web)
  },

  // Rótulos: solo TITULAR y SECUNDARIO del guion. Cada titular se da en líneas para controlar el corte.
  text: {
    s1: { title: ['Mellow,', 'en digital.'], sub: 'Propuesta web · Fary Labs.' },
    s2: { title: ['Una experiencia', 'que abre el apetito.'] },
    s3: { title: ['Cada sabor,', 'su momento.'] },
    s4: { steps: ['Elige.', 'Añade.', 'Revisa.'], sub: 'Flujo de demostración.' },
    s5: { title: ['La esencia de Mellow,', 'en cada detalle.'] },
    s6: { title: ['Mellow,', 'en cada pantalla.'] }, // se muestra al entrar la laptop y luego se retira
    // s7 (recorrido móvil): sin rótulos; la interfaz es la protagonista.
    s8: { wordmark: 'MELLOW', title: ['¿La vemos', 'en acción?'], sub: 'Propuesta web para Mellow · Fary Labs.' },
  },

  // Recursos locales (copias de la web; la web original no se modifica).
  assets: {
    products: {
      lemon: 'assets/products/product-01-hero.webp',
      tiramisu: 'assets/products/product-02-hero.webp',
      chocolate: 'assets/products/product-03-hero.webp',
      magnolia: 'assets/products/product-04-hero.webp',
      pavlova: 'assets/products/product-05-hero.webp',
    },
    captures: {
      desktopHero: 'assets/captures/desktop-hero.png', // portada real, Chocolate al frente (1440×900 @2×)
      // Recorridos reales (scripts/capture-tour.cjs): página completa, cabecera fija y ficha abierta.
      tourDesktop: {
        page: 'assets/captures/tour-desktop-page.png', // 1440 px @2×, portada → catálogo
        header: 'assets/captures/tour-desktop-header.png',
        dialog: 'assets/captures/tour-desktop-dialog.png', // ficha de Tiramisú sobre el catálogo
      },
      tourMobile: {
        page: 'assets/captures/tour-mobile-page.png', // 390 px @2×, portada → Magnolia
        header: 'assets/captures/tour-mobile-header.png',
        dialog: 'assets/captures/tour-mobile-dialog.png', // ficha de Magnolia
      },
      flow: [
        'assets/captures/flow-0-ficha.png', // ficha de Pavlova abierta
        'assets/captures/flow-1-elige.png', // Dulce de leche elegido (REF 40.00)
        'assets/captures/flow-2-anade.png', // añadido: aviso real de la web
        'assets/captures/flow-3-revisa.png', // resumen del carrito: 1 × Pavlova · Dulce de leche
      ],
    },
  },

  // Ventanas de cada escena [inicio, fin) en segundos.
  scenes: {
    s1: [0, 3],
    s2: [3, 8],
    s3: [8, 12],
    s4: [12, 17],
    s5: [17, 21],
    s6: [21, 28], // computadora
    s7: [28, 35], // celular
    s8: [35, 40], // cierre
  },
  // Todo el movimiento termina aquí; desde este instante el encuadre queda quieto.
  lastMotionAt: 37.3,

  type: { titleMax: 110, titleMin: 76, sub: 38 },
}
