"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { HERO_SPEED, heroStages, stageAt } from "@/data/heroStages";
import { track } from "@/lib/analytics";
import { ArrowRight } from "../Icon";
import { HeroLaptop, showHeroPoster } from "./HeroLaptop";
import { HeroCaption } from "./HeroCaption";
import { HeroPlayback } from "./HeroPlayback";
import { heroStarterScript } from "./heroStarter";

/**
 * Hero: un solo mensaje y la laptop como protagonista. La laptop es la misma de la intro 3D (aquí,
 * su render fijo) y reproduce un recorrido por Bunzo Burgers (concepto). El pie de foto cambia con
 * el video: su tiempo real (`currentTime`) es la única fuente de verdad, sin temporizadores propios;
 * si el video se retrasa o se pausa, el texto espera. El scroll no controla nada aquí.
 * El video corre cuando la laptop se ve: abierta en la intro 3D o con el hero en pantalla.
 */
export function HeroExperience() {
  const root = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [stage, setStage] = useState(0);
  const [paused, setPaused] = useState(false);
  const wanted = useRef(false);
  const userPaused = useRef(false);

  const sync = useCallback(() => {
    const i = stageAt(video.current?.currentTime ?? 0);
    setStage((prev) => (prev === i ? prev : i));
  }, []);

  // Si aún no hay datos, play() queda en espera y el video arranca en cuanto puede; mientras tanto
  // se ve el póster, que es su primer fotograma.
  const play = useCallback(() => {
    if (userPaused.current || !wanted.current) return;
    const v = video.current;
    if (!v) return;
    v.defaultPlaybackRate = HERO_SPEED;
    v.playbackRate = HERO_SPEED;
    v.play().catch(() => retryOnGesture(v, play));
  }, []);

  const pause = useCallback(() => video.current?.pause(), []);

  // Sincronía: un requestAnimationFrame mientras el componente vive, más los eventos del video.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      sync();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const v = video.current;
    v?.addEventListener("timeupdate", sync);
    v?.addEventListener("seeked", sync);
    return () => {
      cancelAnimationFrame(raf);
      v?.removeEventListener("timeupdate", sync);
      v?.removeEventListener("seeked", sync);
    };
  }, [sync]);

  // Cuándo corre el video: con la laptop de la intro abierta, o con el hero a la vista y sin la intro
  // delante; nunca con la pestaña oculta. Con menos movimiento empieza en pausa.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      userPaused.current = true;
      setPaused(true);
      if (video.current) video.current.dataset.userPaused = "1";
    }
    let visible = false;
    window.__faryHeroReact = true;
    const update = () => {
      const shown = window.__faryIntro3dScreen || (visible && !window.__faryIntro3dCover);
      wanted.current = !!shown && document.visibilityState === "visible";
      if (wanted.current) play();
      else pause();
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      update();
    }, { threshold: 0.12 });
    io.observe(el);
    // Si la laptop de la intro se vuelve a cerrar, el recorrido reinicia: al abrirla, empieza de cero.
    const onClosed = () => {
      if (video.current) video.current.currentTime = 0;
    };
    const onScreen = () => update();
    document.addEventListener("visibilitychange", update);
    window.addEventListener("fary:intro3d-cover", update);
    window.addEventListener("fary:intro3d-screen", onScreen);
    window.addEventListener("fary:intro3d-closed", onClosed);
    update();
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("fary:intro3d-cover", update);
      window.removeEventListener("fary:intro3d-screen", onScreen);
      window.removeEventListener("fary:intro3d-closed", onClosed);
    };
  }, [play, pause]);

  // Póster del video: cuando el hero se acerca (con la intro 3D, varias pantallas más abajo).
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        showHeroPoster(video.current);
        io.disconnect();
      },
      { rootMargin: "150% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Medición: cada etapa numerada que se llega a ver (una vez por etapa y visita).
  const seen = useRef(new Set<number>());
  useEffect(() => {
    const s = heroStages[stage];
    if (!s.id || seen.current.has(stage)) return;
    seen.current.add(stage);
    track("hero_stage_view", { stage: s.id, title: s.title });
  }, [stage]);

  function togglePause() {
    userPaused.current = !userPaused.current;
    setPaused(userPaused.current);
    // El reintento por gesto no debe reanudar un video que la persona pausó.
    if (video.current) {
      if (userPaused.current) video.current.dataset.userPaused = "1";
      else delete video.current.dataset.userPaused;
    }
    if (userPaused.current) pause();
    else play();
  }

  return (
    <section id="inicio" className="hero" aria-labelledby="hero-title" ref={root}>
      <div className="hero__inner">
        <header className="hero__head">
          <h1 id="hero-title" className="hero__title">
            Transformamos ideas en productos digitales.
          </h1>
          <a href="#contacto" className="btn btn--dark hero__cta">
            Comenzar proyecto <ArrowRight className="btn__arrow" />
          </a>
        </header>

        <HeroLaptop videoRef={video} />

        <div className="hero__meta">
          <HeroCaption stage={stage} />
          <div className="hero__onscreen">
            <span>
              En pantalla: <b>Bunzo Burgers</b>, concepto de Fary Labs
            </span>
            <HeroPlayback paused={paused} onToggle={togglePause} />
          </div>
        </div>
      </div>
      {/* Arranque sin esperar al JavaScript de la página (ver heroStarter.ts). */}
      <script dangerouslySetInnerHTML={{ __html: heroStarterScript() }} />
    </section>
  );
}

/**
 * Si el navegador bloquea el arranque automático (p. ej. iPhone en modo de bajo consumo), el video
 * arranca en el primer toque, tecla o rueda. Un solo juego de escuchas por video y el reintento pasa
 * por `play`, que comprueba si el video debe correr en ese momento.
 */
const pendingRetry = new WeakSet<HTMLVideoElement>();
function retryOnGesture(v: HTMLVideoElement, play: () => void) {
  if (pendingRetry.has(v)) return;
  pendingRetry.add(v);
  const events = ["touchstart", "pointerdown", "keydown", "wheel"] as const;
  const go = () => {
    events.forEach((e) => window.removeEventListener(e, go));
    pendingRetry.delete(v);
    play();
  };
  events.forEach((e) => window.addEventListener(e, go, { passive: true }));
}
