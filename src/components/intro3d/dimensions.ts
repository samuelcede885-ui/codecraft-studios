/**
 * Medidas de la laptop (unidades de 10 cm). Deben coincidir con scripts/build-laptop-glb.mjs.
 * Se comparten entre la escena 3D y el render fijo de la laptop del hero.
 */
export const LAPTOP = {
  W: 3.1,
  SW: 2.98,
  SH: (2.98 * 9) / 16,
  TOP: 0.07,
  CHIN: 0.16,
  HB: 0.1,
  get D() {
    return this.TOP + this.SH + this.CHIN;
  },
} as const;

/** Apertura final de la tapa: 100°, la pantalla queda inclinada 10° hacia atrás. */
export const OPEN_DEG = 100;
/** Elevación de la mirada de frente: perpendicular a la pantalla abierta. */
export const FRONT_ELEV = OPEN_DEG - 90;
/** Distancia de la cámara a la pantalla en la pose final (perspectiva suave, de producto). */
export const FINAL_DIST = 12;
