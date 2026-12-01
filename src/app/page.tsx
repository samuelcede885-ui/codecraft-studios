import { preload } from "react-dom";
import { site } from "@/config/site";
import { Header } from "@/components/Header";
import { HeroExperience } from "@/components/hero/HeroExperience";
import { LaptopIntro } from "@/components/intro3d/LaptopIntro";
import { FeaturedProject } from "@/components/portfolio/FeaturedProject";
import { ProjectCategories } from "@/components/portfolio/ProjectCategories";
import { ProjectGrid } from "@/components/portfolio/ProjectGrid";
import { ServicesAccordion } from "@/components/services/ServicesAccordion";
import { PricingPlans } from "@/components/plans/PricingPlans";
import { ProcessTimeline } from "@/components/process/ProcessTimeline";
import { FinalCTA } from "@/components/FinalCTA";
import { ScrollEffects } from "@/components/ScrollEffects";
import { SmoothScroll } from "@/components/SmoothScroll";
import { ContextCursor } from "@/components/ContextCursor";
import { InspirationShowreel } from "@/components/showreel/InspirationShowreel";
import { MobileQuoteBar } from "@/components/MobileQuoteBar";
import { withBase } from "@/lib/paths";

/** Datos estructurados: solo lo que es real (nombre, descripción y, si existe, el dominio). */
const organization = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: site.name,
  description: site.description,
  ...(site.url ? { url: site.url } : {}),
};

export default function Home() {
  // Primera imagen que se ve (LCP): el póster de la intro 3D (la laptop cerrada). El del video del
  // hero ya no es lo primero en pantalla, así que no compite con él.
  // Cada pantalla precarga solo su versión (la vertical, en móvil), igual que el <picture>.
  preload(withBase("/intro3d/poster-closed.webp"), { as: "image", fetchPriority: "high", media: "(min-aspect-ratio: 1/1)" });
  preload(withBase("/intro3d/poster-closed-portrait.webp"), { as: "image", fetchPriority: "high", media: "(max-aspect-ratio: 1/1)" });
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organization) }} />
      <Header />
      <main id="contenido">
        <LaptopIntro />
        <HeroExperience />
        <FeaturedProject />
        <ProjectGrid />
        <ProjectCategories />
        <ServicesAccordion />
        <PricingPlans />
        <ProcessTimeline />
        <FinalCTA />
      </main>
      <SmoothScroll />
      <ScrollEffects />
      <ContextCursor />
      <InspirationShowreel />
      <MobileQuoteBar />
    </>
  );
}
