import type { Metadata, Viewport } from "next";
import { Fira_Code, Plus_Jakarta_Sans, Rubik } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

const rubik = Rubik({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-rubik",
  display: "swap",
});

const fira = Fira_Code({
  subsets: ["latin"],
  weight: ["500", "600"],
  variable: "--font-fira",
  display: "swap",
});

export const metadata: Metadata = {
  title: "TropiGO | Movemos el Trópico — Delivery & Mototaxis en Ivirgarzama",
  description:
    "Plataforma profesional de delivery de comida, compras de farmacia, mandados express y mototaxis en Ivirgarzama y el Trópico de Cochabamba.",
  applicationName: "TropiGO",
  appleWebApp: {
    capable: true,
    title: "TropiGO",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#402B42",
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
