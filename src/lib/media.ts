/**
 * Un solo video "protagonista" a la vez en el portafolio: cuando un preview (tarjeta, vista previa
 * o showreel) empieza, el proyecto destacado se pausa; cuando termina, el destacado sigue si se ve.
 */
export const MEDIA_CLAIM = "fary:media-claim";
export const MEDIA_RELEASE = "fary:media-release";

export function claimPlayback(v: HTMLVideoElement | null) {
  window.dispatchEvent(new CustomEvent<HTMLVideoElement | null>(MEDIA_CLAIM, { detail: v }));
}
export function releasePlayback(v: HTMLVideoElement | null) {
  window.dispatchEvent(new CustomEvent<HTMLVideoElement | null>(MEDIA_RELEASE, { detail: v }));
}
