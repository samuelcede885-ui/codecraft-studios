import type { Metadata, Viewport } from "next";
import { Anton, Inter, Lato, Oswald } from "next/font/google";
import "./globals.css";
import { site } from "@/config/site";
import { AnalyticsClicks } from "@/components/analytics/AnalyticsClicks";

// Tipografías de marca: Lato en pesos altos para titulares e Inter para texto e interfaces.
const inter = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const lato = Lato({ subsets: ["latin"], weight: ["700", "900"], variable: "--font-display", display: "swap" });
// Tipografías de la tienda Gramercy (pantallas HTML de servicios y portadas). La laptop del hero
// muestra un video, así que no se precargan: no compiten con el video al entrar.
const anton = Anton({ subsets: ["latin"], weight: "400", variable: "--font-gm-display", display: "swap", preload: false });
const oswald = Oswald({ subsets: ["latin"], weight: ["300", "400"], variable: "--font-gm-ui", display: "swap", preload: false });

// Antes del primer pintado: al recargar o volver a abrir la página se empieza siempre arriba (en la
// laptop): el navegador no restaura el scroll ni salta a un ancla que quedó en la dirección (#planes…).
// Un enlace que trae ancla a propósito (/#cotizacion) sí se respeta. Además, con menos movimiento,
// ahorro de datos o poca memoria se marca `no-intro3d`: la intro 3D no se muestra y el hero (con el
// render de la misma laptop) es lo primero, sin saltos de diseño al cargar.
const headScript = `try{history.scrollRestoration="manual";var n=performance.getEntriesByType("navigation")[0];if(location.hash&&n&&n.type!=="navigate")history.replaceState(history.state,"",location.pathname+location.search)}catch(e){}try{var c=navigator.connection,m=navigator.deviceMemory;if(matchMedia("(prefers-reduced-motion: reduce)").matches||(c&&c.saveData)||(m!==undefined&&m<3))document.documentElement.classList.add("no-intro3d")}catch(e){}`;

const title = "Fary Labs — Transformamos ideas en productos digitales";

export const metadata: Metadata = {
  ...(site.url ? { metadataBase: new URL(site.url), alternates: { canonical: "/" } } : {}),
  title: { default: title, template: "%s | Fary Labs" },
  description: site.description,
  applicationName: site.name,
  openGraph: {
    type: "website",
    locale: "es_ES",
    siteName: site.name,
    title,
    description: site.description,
    // Las imágenes de Open Graph necesitan URL absoluta: solo con dominio definido.
    ...(site.url ? { images: [{ url: "/projects/gramercy/thumb.webp", width: 1600, height: 900, alt: "Gramercy, concepto de e-commerce de Fary Labs" }] } : {}),
  },
  twitter: { card: "summary_large_image", title, description: site.description },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#f5f5f3",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="es"
      className={`${inter.variable} ${lato.variable} ${anton.variable} ${oswald.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: headScript }} />
      </head>
      <body>
        <a href="#contenido" className="skip-link">
          Saltar al contenido
        </a>
        {children}
        <AnalyticsClicks />
      </body>
    </html>
  );
}
