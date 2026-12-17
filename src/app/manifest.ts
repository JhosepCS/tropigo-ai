import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "TropiGO — Delivery y mototaxi en Ivirgarzama",
    short_name: "TropiGO",
    description:
      "Pide delivery, mandados y mototaxi en Ivirgarzama y el Trópico de Cochabamba. Pagas en efectivo o con QR.",
    lang: "es-BO",
    dir: "ltr",
    start_url: "/pedir?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#280119",
    theme_color: "#280119",
    categories: ["food", "shopping", "travel"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Pedir delivery",
        short_name: "Delivery",
        url: "/pedir?tab=delivery",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Pedir mototaxi",
        short_name: "Mototaxi",
        url: "/pedir?tab=mototaxi",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Rastrear pedido",
        short_name: "Rastreo",
        url: "/pedir?tab=rastreo",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
    ],
  };
}
