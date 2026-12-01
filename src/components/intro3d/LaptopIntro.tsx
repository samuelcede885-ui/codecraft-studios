"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { withBase } from "@/lib/paths";
import { assetUrl } from "@/lib/assets";
import { HERO_POSTER } from "../hero/HeroLaptop";
import type { HeroLidRect, LaptopScene } from "./scene";

gsap.registerPlugin(ScrollTrigger);

declare global {
  interface Window {
    /** La intro 3D cubre el hero. */
    __faryIntro3dCover?: boolean;
    /** La laptop de la intro está abierta y su pantalla (el video del hero) debe reproducirse. */
    __faryIntro3dScreen?: boolean;
  }
}

type Mode = "3d" | "static";

/** Sin WebGL, con ahorro de datos, poca memoria o menos movimiento: imagen fija, sin pin. */
function pickMode(): Mode {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return "static";
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return "static";
  if (nav.deviceMemory !== undefined && nav.deviceMemory < 3) return "static";
  try {
    const c = document.createElement("canvas");
    if (!(c.getContext("webgl2") || c.getContext("webgl"))) return "static";
  } catch {
    return "static";
  }
  return "3d";
}

/**
 * Tapa de la laptop del hero, en px, tal como se verá cuando el hero llegue arriba (el momento en
 * que termina la intro): la laptop 3D aterriza exactamente ahí. Es una sola laptop.
 */
function heroLid(): HeroLidRect | null {
  const hero = document.getElementById("inicio");
  const lid = hero?.querySelector<HTMLElement>(".laptop__lid");
  if (!hero || !lid) return null;
  const h = hero.getBoundingClientRect();
  const r = lid.getBoundingClientRect();
  return { cx: r.left + r.width / 2, cy: r.top - h.top + r.height / 2, w: r.width };
}

/**
 * Precarga del video: en móviles `preload` no siempre descarga nada. Un play/pause silencioso deja
 * listos los primeros fotogramas para que, al abrirse la tapa, el video arranque al instante.
 */
function warmUp(v: HTMLVideoElement | null) {
  if (!v) return;
  v.preload = "auto";
  if (v.readyState >= 3 || window.__faryIntro3dScreen) return;
  const p = v.play();
  p?.then(() => {
    if (window.__faryIntro3dScreen) return;
    v.pause();
    v.currentTime = 0;
  }).catch(() => undefined);
}

function setScreen(on: boolean) {
  if (!!window.__faryIntro3dScreen === on) return;
  window.__faryIntro3dScreen = on;
  window.dispatchEvent(new CustomEvent("fary:intro3d-screen", { detail: on }));
}

function setCover(cover: boolean) {
  if (window.__faryIntro3dCover === cover) return;
  window.__faryIntro3dCover = cover;
  window.dispatchEvent(new CustomEvent("fary:intro3d-cover", { detail: cover }));
}

/**
 * Introducción 3D del sitio (antes del hero): una laptop de aluminio gris espacial en un estudio
 * blanco. Con el scroll (sección fija con ScrollTrigger pin) se ve cerrada con el isotipo, gira 360°,
 * se abre por la bisagra, queda de frente y se enciende, y la cámara se acerca hasta que la laptop
 * queda exactamente sobre la del hero (que está justo debajo): es la misma laptop, y el resto del
 * hero aparece a su alrededor. Carga progresiva: primero un póster ligero; Three.js y el modelo después.
 */
export function LaptopIntro() {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<Mode>("3d");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const m = pickMode();
    setMode(m);
    if (m === "static") {
      setCover(false);
      setScreen(false);
    }
  }, []);

  useEffect(() => {
    if (mode !== "3d") return;
    const el = root.current;
    const st = stage.current;
    const cv = canvas.current;
    if (!el || !st || !cv) return;
    const mobile = window.matchMedia("(max-width: 767px), (pointer: coarse)").matches;
    ScrollTrigger.config({ ignoreMobileResize: true });

    let scene: LaptopScene | null = null;
    let disposed = false;
    let progress = 0;
    const hint = el.querySelector<HTMLElement>(".intro3d__hint");

    const apply = (p: number) => {
      progress = p;
      scene?.setProgress(p);
      // El video arranca en cuanto la tapa empieza a abrirse (con margen para no parpadear al ir y volver).
      if (p >= 0.49) setScreen(true);
      else if (p < 0.45) setScreen(false);
      if (hint) hint.style.opacity = String(Math.max(0, 1 - p / 0.04));
    };
    // Fundido con el hero real: cuando el acercamiento termina, la pantalla ocupa todo el encuadre
    // y el hero real está justo debajo, alineado. Un fundido breve (por tiempo, no por scroll) los
    // une; si se sigue bajando, el escenario ya soltado sube junto con el hero. Al volver, reaparece.
    let revealed = false;
    setCover(true);
    const reveal = (on: boolean) => {
      if (revealed === on) return;
      revealed = on;
      setCover(!on);
      st.style.pointerEvents = on ? "none" : "";
      if (!on) scene?.setVisible(true);
      gsap.to(st, {
        autoAlpha: on ? 0 : 1,
        duration: on ? 0.55 : 0.3,
        ease: on ? "power2.out" : "power2.in",
        overwrite: true,
        onComplete: () => on && scene?.setVisible(false),
      });
    };

    const trigger = ScrollTrigger.create({
      trigger: el,
      start: "top top",
      end: "bottom bottom",
      pin: st,
      pinSpacing: false,
      onUpdate: (self) => apply(self.progress),
      onRefresh: (self) => {
        apply(self.progress);
        reveal(self.progress >= 1);
      },
      onLeave: () => reveal(true),
      onEnterBack: () => reveal(false),
    });
    apply(trigger.progress);
    reveal(trigger.progress >= 1);

    // Carga progresiva de la escena.
    const load = async () => {
      const { createLaptopScene } = await import("./scene");
      if (disposed) return;
      scene = await createLaptopScene({
        canvas: cv,
        modelUrl: withBase("/intro3d/laptop.glb"),
        // La pantalla muestra lo mismo que la laptop del hero al llegar: el primer fotograma de su video.
        screenUrl: assetUrl(HERO_POSTER),
        screenVideo: document.querySelector<HTMLVideoElement>("#inicio .hero-video"),
        mobile,
        heroLid,
        onFirstFrame: () => setReady(true),
      });
      if (disposed) return scene.dispose();
      scene.setProgress(progress);
      warmUp(document.querySelector<HTMLVideoElement>("#inicio .hero-video"));
    };
    // Si la escena no puede crearse (el modelo no llega, el contexto WebGL falla) o el navegador
    // pierde el contexto más tarde (frecuente en móviles al volver de segundo plano), se pasa a la
    // alternativa estática en vez de dejar una sección fija sin animación.
    const fallback = () => {
      if (!disposed) setMode("static");
    };
    const onContextLost = (e: Event) => {
      e.preventDefault();
      fallback();
    };
    cv.addEventListener("webglcontextlost", onContextLost);
    const run = () => load().catch(fallback);
    // Three.js (≈ 130 KB comprimido), el modelo y el video no compiten con la carga inicial: el
    // póster ya muestra el primer fotograma (la laptop cerrada). Se cargan en la primera interacción
    // (rueda, toque, tecla) o, si no la hay, cuando el navegador queda libre tras la página.
    const gestures = ["wheel", "touchstart", "pointerdown", "keydown", "scroll"] as const;
    let started = false;
    let idleTimer = 0;
    const start = () => {
      if (started) return;
      started = true;
      gestures.forEach((g) => window.removeEventListener(g, start));
      window.clearTimeout(idleTimer);
      run();
    };
    const whenIdle = () => {
      const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
      idleTimer = window.setTimeout(() => (idle ? idle(start, { timeout: 2000 }) : start()), 3500);
    };
    gestures.forEach((g) => window.addEventListener(g, start, { passive: true }));
    // Si la página se abre ya desplazada (recarga, ancla), la escena hace falta de inmediato.
    if (window.scrollY > 0) start();
    else if (document.readyState === "complete") whenIdle();
    else window.addEventListener("load", whenIdle, { once: true });

    // Al cambiar el tamaño (o las alturas), se vuelve a medir la laptop del hero.
    const onResize = () => scene?.resize();
    window.addEventListener("resize", onResize);
    ScrollTrigger.addEventListener("refresh", onResize);
    // Las fuentes y la intro cambian alturas: recalcular el pin.
    document.fonts?.ready.then(() => ScrollTrigger.refresh());

    return () => {
      disposed = true;
      cv.removeEventListener("webglcontextlost", onContextLost);
      window.removeEventListener("load", whenIdle);
      gestures.forEach((g) => window.removeEventListener(g, start));
      window.clearTimeout(idleTimer);
      window.removeEventListener("resize", onResize);
      ScrollTrigger.removeEventListener("refresh", onResize);
      trigger.kill();
      scene?.dispose();
      setCover(false);
      setScreen(false);
    };
  }, [mode]);

  return (
    <section
      ref={root}
      className={`intro3d is-${mode} ${ready ? "is-ready" : ""}`}
      aria-label="Presentación de Fary Labs"
      suppressHydrationWarning
    >
      <div className="intro3d__stage" ref={stage}>
        {/* Póster: primer fotograma (cerrada) mientras carga la escena; en modo estático, la laptop abierta. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          className="intro3d__poster"
          src={withBase(mode === "static" ? "/intro3d/poster-open.webp" : "/intro3d/poster-closed.webp")}
          alt={mode === "static" ? "Laptop de Fary Labs abierta mostrando la web del estudio" : ""}
          aria-hidden={mode === "static" ? undefined : true}
          fetchPriority="high"
          decoding="async"
        />
        {mode === "3d" && <canvas ref={canvas} className="intro3d__canvas" aria-hidden="true" />}
        <p className="intro3d__hint" aria-hidden="true">
          <span className="stage__mouse" />
          Desliza para descubrir
        </p>
      </div>
    </section>
  );
}
