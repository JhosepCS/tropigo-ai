import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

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

export const metadata: Metadata = {
  title: "TropiGO | Tu delivery tropical, rápido y fresco — Ivirgarzama",
  description:
    "Tu delivery tropical, rápido y fresco. Delivery, restaurantes, farmacias, viajes y envíos en Ivirgarzama y el Trópico de Cochabamba.",
  applicationName: "TropiGO",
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
      </body>
    </html>
  );
}
