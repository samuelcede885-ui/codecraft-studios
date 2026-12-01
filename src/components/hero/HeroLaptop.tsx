import type { CSSProperties, Ref } from "react";
import { assetUrl } from "@/lib/assets";
import device from "@/data/heroDevice.json";

/**
 * Video del recorrido por Bunzo Burgers (concepto): 1280 px en pantallas grandes y 960 px en el
 * resto, a 20 fps (a HERO_SPEED = 1,5 se ve a 30 fps). Se graba con scripts/record-hero-bunzo.mjs.
 */
export const HERO_VIDEO = "/projects/bunzo/hero";
export const HERO_VIDEO_HD = "/projects/bunzo/hero-hd";
export const HERO_POSTER = "/projects/bunzo/poster.webp";

/**
 * Laptop del hero: el render fotográfico de la misma laptop 3D de la intro (misma pose final,
 * public/intro3d/laptop-front*.webp, generado con scripts/capture-intro3d.mjs) y, en su pantalla,
 * el video. La intro 3D aterriza exactamente aquí. No se mueve: solo cambia el video.
 * Solo precarga los metadatos: la intro 3D pide el video completo al cargarse.
 */
export function HeroLaptop({ videoRef }: { videoRef: Ref<HTMLVideoElement> }) {
  const s = device.screen;
  const style = {
    "--device-ratio": `${device.width} / ${device.height}`,
    "--scr-x": `${(s.x / device.width) * 100}%`,
    "--scr-y": `${(s.y / device.height) * 100}%`,
    "--scr-w": `${(s.w / device.width) * 100}%`,
    "--scr-h": `${(s.h / device.height) * 100}%`,
  } as CSSProperties;
  return (
    <div className="hero-device" style={style}>
      {/* eslint-disable-next-line @next/next/no-img-element -- export estático sin optimizador de imágenes */}
      <img
        className="hero-device__img"
        src={assetUrl("/intro3d/laptop-front-1600.webp")}
        srcSet={`${assetUrl("/intro3d/laptop-front-1600.webp")} 1600w, ${assetUrl("/intro3d/laptop-front.webp")} ${device.width}w`}
        sizes="(min-width: 1100px) 980px, 94vw"
        width={device.width}
        height={device.height}
        alt=""
        /* Con la intro 3D, el hero queda varias pantallas más abajo: que no compita con el póster. */
        loading="lazy"
        decoding="async"
      />
      <div className="hero-device__screen">
        <video
          ref={videoRef}
          className="hero-video"
          muted
          playsInline
          loop
          preload="metadata"
          /* El póster se asigna al acercarse el hero (ver showHeroPoster): con la intro 3D delante no
             compite con la primera imagen. */
          data-poster={assetUrl(HERO_POSTER)}
          disablePictureInPicture
          disableRemotePlayback
          aria-label="Recorrido por Bunzo Burgers, concepto de restaurante diseñado por Fary Labs"
          tabIndex={-1}
        >
          {/* MP4 (H.264) primero: en iPhone se decodifica por hardware. La versión de 1280 px solo en
              pantallas grandes, donde se nota. */}
          <source src={assetUrl(`${HERO_VIDEO_HD}.mp4`)} type="video/mp4" media="(min-width: 900px)" />
          <source src={assetUrl(`${HERO_VIDEO_HD}.webm`)} type="video/webm" media="(min-width: 900px)" />
          <source src={assetUrl(`${HERO_VIDEO}.mp4`)} type="video/mp4" />
          <source src={assetUrl(`${HERO_VIDEO}.webm`)} type="video/webm" />
        </video>
      </div>
    </div>
  );
}

/** Asigna el póster del video del hero (idempotente). */
export function showHeroPoster(v: HTMLVideoElement | null) {
  if (v && !v.getAttribute("poster") && v.dataset.poster) v.poster = v.dataset.poster;
}
