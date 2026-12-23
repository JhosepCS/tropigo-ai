import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { getAppUrl } from "@/lib/app-url";
import { PwaRegister } from "@/components/pwa-register";
import "./globals.css";
// CSS de Leaflet local (antes se inyectaba desde unpkg en cada mapa):
// evita una conexión externa extra en redes lentas y funciona sin CDN.
import "leaflet/dist/leaflet.css";

// Fuentes autoalojadas: el build no depende de Google Fonts (Docker/GHCR).
const jakarta = localFont({
  src: "./fonts/PlusJakartaSans-Variable.woff2",
  weight: "200 800",
  variable: "--font-jakarta",
  display: "swap",
  fallback: ["system-ui", "sans-serif"],
});

const rubik = localFont({
  src: "./fonts/Rubik-Variable.woff2",
  weight: "300 900",
  variable: "--font-rubik",
  display: "swap",
  fallback: ["system-ui", "sans-serif"],
});

const fira = localFont({
  src: "./fonts/FiraCode-Variable.woff2",
  weight: "300 700",
  variable: "--font-fira",
  display: "swap",
  fallback: ["ui-monospace", "monospace"],
});

const APP_URL = getAppUrl();
const APP_TITLE =
  "TropiGO | Tu delivery tropical, rápido y fresco — Ivirgarzama";
const APP_DESCRIPTION =
  "Tu delivery tropical, rápido y fresco. Delivery, restaurantes, farmacias, viajes y envíos en Ivirgarzama y el Trópico de Cochabamba.";
const OG_IMAGE = "/images/og-tropigo.jpg";

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: APP_TITLE,
    template: "%s | TropiGO",
  },
  description: APP_DESCRIPTION,
  applicationName: "TropiGO",
  manifest: "/manifest.webmanifest",
  alternates: {
    canonical: "/",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
    shortcut: ["/icons/icon-192.png"],
  },
  openGraph: {
    type: "website",
    locale: "es_BO",
    url: "/",
    siteName: "TropiGO",
    title: APP_TITLE,
    description: APP_DESCRIPTION,
    images: [
      {
        url: OG_IMAGE,
        width: 1200,
        height: 630,
        alt: "TropiGO — Delivery tropical, rápido y fresco en Ivirgarzama",
        type: "image/jpeg",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: APP_TITLE,
    description: APP_DESCRIPTION,
    images: [{ url: OG_IMAGE, alt: "TropiGO en Ivirgarzama" }],
  },
  appleWebApp: {
    capable: true,
    title: "TropiGO",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#280119",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="es"
      className={`${jakarta.variable} ${rubik.variable} ${fira.variable}`}
    >
      <body className="min-h-screen bg-light-surface-container-low font-sans text-light-on-surface antialiased dark:bg-dark-background dark:text-dark-on-background">
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
