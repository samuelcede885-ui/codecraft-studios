import { heroStages } from "@/data/heroStages";

export const stageState = (i: number, stage: number) => (i === stage ? "active" : i < stage ? "past" : "next");

/**
 * Pie de foto del hero, sincronizado con el video (la única fuente de tiempo es `currentTime`).
 * Un solo texto visible a la vez: todas las líneas se apilan en la misma celda, así que cambiar de
 * etapa nunca mueve la laptop. La apertura muestra la descripción; las etapas, número y título.
 */
export function HeroCaption({ stage }: { stage: number }) {
  return (
    <p className="hero-caption" aria-live="polite">
      {heroStages.map((s, i) => (
        <span key={s.title} className="hero-caption__item" data-state={stageState(i, stage)} aria-hidden={i !== stage}>
          {s.id ? (
            <>
              <b className="hero-caption__num">{s.id}</b>
              {s.title}
            </>
          ) : (
            s.description
          )}
        </span>
      ))}
    </p>
  );
}
