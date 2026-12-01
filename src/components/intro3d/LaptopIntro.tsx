"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { withBase } from "@/lib/paths";
import { assetUrl } from "@/lib/assets";
import { HERO_POSTER, showHeroPoster } from "../hero/HeroLaptop";
import { FRONT_ELEV } from "./dimensions";
import poster from "@/data/introPoster.json";
import type { DeviceTier, HeroScreenRect, LaptopScene, LaptopState } from "./scene";

gsap.registerPlugin(ScrollTrigger);

declare global {
  interface Window {
    /** La intro 3D cubre el hero. */
    __faryIntro3dCover?: boolean;
    /** La laptop de la intro está abierta y su pantalla (el video del hero) debe reproducirse. */
    __faryIntro3dScreen?: boolean;
    /** Resultado del render fijo (scripts/capture-intro3d.mjs). */
    __faryStill?: { screen: { x: number; y: number; w: number; h: number } };
  }
}

type Mode = "3d" | "static";

/**
 * Nivel del dispositivo. Sin WebGL, con ahorro de datos, poca memoria o menos movimiento: sin
 * escena 3D (el hero, con el render de la misma laptop, es lo primero que se ve). En móviles, menos
 * resolución y una sombra más ligera; en móviles modestos, menos aún.
 */
function pickTier(): { mode: Mode; tier: DeviceTier } {
  const tier: DeviceTier = { dpr: 2, antialias: true, shadow: 512 };
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return { mode: "static", tier };
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return { mode: "static", tier };
  if (nav.deviceMemory !== undefined && nav.deviceMemory < 3) return { mode: "static", tier };
  try {
    const c = document.createElement("canvas");
    if (!(c.getContext("webgl2") || c.getContext("webgl"))) return { mode: "static", tier };
  } catch {
    return { mode: "static", tier };
  }
  const mobile = window.matchMedia("(max-width: 767px), (pointer: coarse)").matches;
  if (mobile) {
    tier.dpr = (navigator.hardwareConcurrency ?? 8) <= 4 ? 1.25 : 1.6;
    tier.shadow = 256;
  }
  return { mode: "3d", tier };
}

/** Pantalla de la laptop del hero, en px, tal como se verá cuando el hero llegue arriba. */
function heroScreen(): HeroScreenRect | null {
  const hero = document.getElementById("inicio");
  const scr = hero?.querySelector<HTMLElement>(".hero-device__screen");
  if (!hero || !scr) return null;
  const h = hero.getBoundingClientRect();
  const r = scr.getBoundingClientRect();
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
  v.play()
    ?.then(() => {
      if (window.__faryIntro3dScreen) return;
      v.pause();
      v.currentTime = 0;
    })
    .catch(() => undefined);
}

function setScreen(on: boolean) {
  if (on) markOpened();
  if (!!window.__faryIntro3dScreen === on) return;
  window.__faryIntro3dScreen = on;
  window.dispatchEvent(new CustomEvent("fary:intro3d-screen", { detail: on }));
}

let wasClosed = true;
/** La laptop se cerró: el recorrido reinicia (al abrirla, empieza de cero). Una vez por cierre. */
function resetVideo() {
  if (wasClosed) return;
  wasClosed = true;
  window.dispatchEvent(new Event("fary:intro3d-closed"));
}
function markOpened() {
  wasClosed = false;
}

function setCover(cover: boolean) {
  if (window.__faryIntro3dCover === cover) return;
  window.__faryIntro3dCover = cover;
  window.dispatchEvent(new CustomEvent("fary:intro3d-cover", { detail: cover }));
}

/**
 * Introducción del sitio: lo primero que se ve es la laptop. Una sola timeline de GSAP, controlada
 * por el scroll (ScrollTrigger con pin y scrub), mueve la escena en cinco escenas reversibles:
 *   0–15 % cerrada, centrada, con el isotipo · 15–45 % giro lateral · 45–70 % apertura por la
 *   bisagra mientras la cámara sigue · 70–90 % de frente, con Bunzo Burgers en pantalla ·
 *   90–100 % acercamiento hasta quedar exactamente sobre la laptop del hero, que está debajo.
 * Es la misma laptop: la pantalla 3D reproduce el mismo <video> del hero y su pose final coincide
 * con el render fijo del hero. Carga progresiva: un póster con el primer fotograma; Three.js, el
 * modelo y el HDRI en la primera interacción o con el navegador libre.
 */
export function LaptopIntro() {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<Mode>("3d");
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const tierRef = useRef<DeviceTier | null>(null);

  useEffect(() => {
    const t = pickTier();
    tierRef.current = t.tier;
    // Render fijo para generar la imagen del hero (scripts/capture-intro3d.mjs).
    if (new URLSearchParams(location.search).has("laptop-still")) {
      setMode("3d");
      return;
    }
    setMode(t.mode);
    if (t.mode === "static") {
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
    const params = new URLSearchParams(location.search);
    const stillMode = params.has("laptop-still");
    ScrollTrigger.config({ ignoreMobileResize: true });

    let scene: LaptopScene | null = null;
    let disposed = false;
    const portrait = window.innerWidth < window.innerHeight;
    const hint = el.querySelector<HTMLElement>(".intro3d__hint");

    // ── Una sola timeline principal (duración 1 = recorrido completo) ────────────────────────
    const state: LaptopState = { rot: 0, open: 0, elev: 89.5, frame: 0, aim: 0, light: 0, land: 0 };
    const push = () => scene?.setState({ ...state });
    const tl = gsap.timeline({ paused: true, defaults: { ease: "power2.inOut" }, onUpdate: () => { push(); syncReveal(); } });
    tl.to(state, { rot: 1, elev: 24, frame: 1, duration: 0.3 }, 0.15) // escena 2: giro lateral
      .to(state, { open: 1, duration: 0.25 }, 0.45) // escena 3: apertura por la bisagra…
      .to(state, { elev: 14, frame: 2, aim: 1, duration: 0.25, ease: "sine.inOut" }, 0.45) // …con la cámara en movimiento
      .to(state, { light: 1, duration: 0.1, ease: "none" }, 0.5)
      .to(state, { elev: FRONT_ELEV, frame: 3, aim: 2, duration: 0.2 }, 0.7) // escena 4: de frente
      .to(state, { land: 1, duration: 0.1, ease: "power3.inOut" }, 0.9) // escena 5: acercamiento
      .set({}, {}, 1);

    // ── Fundido con el hero (es la misma laptop, ya alineada) y aviso al video ─────────────────
    let revealed = false;
    setCover(true);
    const reveal = (on: boolean) => {
      if (revealed === on) return;
      revealed = on;
      setCover(!on);
      // Primero se libera el hero (que sigue el video sin cortes) y luego la pantalla 3D lo suelta.
      if (on) setScreen(false);
      else if (trigger && trigger.progress >= 0.48) setScreen(true);
      st.style.pointerEvents = on ? "none" : "";
      if (!on) scene?.setVisible(true);
      gsap.to(st, {
        autoAlpha: on ? 0 : 1,
        duration: on ? 0.45 : 0.25,
        ease: on ? "power1.out" : "power1.in",
        overwrite: true,
        onComplete: () => on && scene?.setVisible(false),
      });
    };
    // Se funde solo cuando el scroll llegó al final y la timeline (suavizada) también.
    let trigger: ScrollTrigger | null = null;
    const syncReveal = () => trigger && reveal(trigger.progress >= 0.999 && tl.progress() >= 0.995);

    trigger = ScrollTrigger.create({
      trigger: el,
      start: "top top",
      end: "bottom bottom",
      pin: st,
      pinSpacing: false,
      animation: tl,
      scrub: 0.7,
      onUpdate: (self) => {
        const p = self.progress;
        // El video corre con la tapa abierta mientras la intro está delante (con margen al ir y
        // volver); pasada la intro lo gobierna el hero. Al cerrarse la tapa, vuelve a cero.
        setScreen(p >= 0.48 && !revealed);
        if (p < 0.44) resetVideo();
        if (hint) hint.style.opacity = String(Math.max(0, 1 - p / 0.04));
        if (p > 0.015 && !scene) setLoading(true);
        syncReveal();
      },
      onRefresh: () => syncReveal(),
    });

    // ── Carga progresiva de la escena ───────────────────────────────────────────────────────────
    const fallback = () => {
      if (!disposed) setMode("static");
    };
    const onContextLost = (e: Event) => {
      e.preventDefault();
      fallback();
    };
    cv.addEventListener("webglcontextlost", onContextLost);
    const load = async () => {
      const { createLaptopScene } = await import("./scene");
      if (disposed) return;
      const video = document.querySelector<HTMLVideoElement>("#inicio .hero-video");
      scene = await createLaptopScene({
        canvas: cv,
        modelUrl: withBase("/intro3d/laptop.glb"),
        screenUrl: assetUrl(HERO_POSTER),
        screenVideo: stillMode ? null : video,
        tier: stillMode ? { dpr: 1, antialias: true, shadow: 1024 } : tierRef.current!,
        // En vertical empieza a lo largo de la pantalla, con el isotipo hacia arriba.
        rotStart: portrait ? Math.PI / 2 : 0,
        rotEnd: portrait ? 0 : Math.PI * 2,
        heroScreen,
        onFirstFrame: () => {
          setReady(true);
          setLoading(false);
        },
      });
      if (disposed) return scene.dispose();
      if (stillMode) {
        const w = Number(params.get("w") ?? 2400);
        const h = Number(params.get("h") ?? 1500);
        // Espera a que la pantalla tenga el póster.
        await new Promise((r) => setTimeout(r, 800));
        window.__faryStill = scene.still(w, h);
        return;
      }
      push();
      warmUp(video);
      // La intro aterriza sobre el render del hero: que esté listo antes del fundido.
      document.querySelector<HTMLImageElement>(".hero-device__img")?.setAttribute("loading", "eager");
      showHeroPoster(video);
    };
    const run = () => load().catch(fallback);
    // Three.js no compite con la carga inicial: el póster ya muestra el primer fotograma.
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
      idleTimer = window.setTimeout(() => (idle ? idle(start, { timeout: 2000 }) : start()), 2500);
    };
    gestures.forEach((g) => window.addEventListener(g, start, { passive: true }));
    if (stillMode || window.scrollY > 0) start();
    else if (document.readyState === "complete") whenIdle();
    else window.addEventListener("load", whenIdle, { once: true });

    const onResize = () => scene?.resize();
    window.addEventListener("resize", onResize);
    ScrollTrigger.addEventListener("refresh", onResize);
    document.fonts?.ready.then(() => ScrollTrigger.refresh());

    return () => {
      disposed = true;
      cv.removeEventListener("webglcontextlost", onContextLost);
      window.removeEventListener("load", whenIdle);
      gestures.forEach((g) => window.removeEventListener(g, start));
      window.clearTimeout(idleTimer);
      window.removeEventListener("resize", onResize);
      ScrollTrigger.removeEventListener("refresh", onResize);
      trigger?.kill();
      tl.kill();
      scene?.dispose();
      setCover(false);
      setScreen(false);
    };
  }, [mode]);

  // Sin escena 3D, la sección no existe: el hero (con el render de la laptop) es lo primero.
  if (mode === "static") return null;

  return (
    <section
      ref={root}
      className={`intro3d ${ready ? "is-ready" : ""}`}
      aria-label="Presentación de Fary Labs"
      style={{ "--poster-k": poster.k, "--poster-k-portrait": poster.kPortrait } as React.CSSProperties}
      suppressHydrationWarning
    >
      <div className="intro3d__stage" ref={stage}>
        {/* Póster: el primer fotograma (cerrada, vista cenital) mientras carga la escena. */}
        <picture>
          <source media="(max-aspect-ratio: 1/1)" srcSet={withBase("/intro3d/poster-closed-portrait.webp")} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="intro3d__poster" src={withBase("/intro3d/poster-closed.webp")} alt="" aria-hidden="true" fetchPriority="high" decoding="async" />
        </picture>
        <canvas ref={canvas} className="intro3d__canvas" aria-hidden="true" />
        <p className={`intro3d__loader ${loading ? "is-on" : ""}`} role="status">
          <span className="intro3d__spinner" aria-hidden="true" />
          <span className="sr-only">Cargando la presentación</span>
        </p>
        <p className="intro3d__hint" aria-hidden="true">
          <span className="scroll-cue" />
          Desliza
        </p>
      </div>
    </section>
  );
}
