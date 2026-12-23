"use client";

import { useEffect, useState } from "react";
import {
  MAP_PLACE_CATEGORY_META,
  type MapPlaceCategory,
} from "@/lib/map/places";

/** Fondo pastel por categoría para marcadores y logos de respaldo. */
export const PLACE_CATEGORY_BG: Record<MapPlaceCategory, string> = {
  TIENDA: "#EAF3EC",
  RESTAURANTE: "#FBEADF",
  MERCADO: "#FDF2CC",
  HOSPITAL: "#FDF0EC",
  HOTEL: "#F2E9F3",
  EDUCACION: "#EAF3EC",
  TERMINAL: "#FDF2CC",
  RESIDENCIAL: "#FAF7F2",
  CALLE: "#FAF7F2",
  GENERAL: "#FAF7F2",
};

export function PlaceLogo({
  logoUrl,
  category,
  emoji,
  className = "h-10 w-10",
  emojiClassName = "text-[18px]",
}: {
  logoUrl: string | null | undefined;
  category: MapPlaceCategory;
  /** Emoji derivado (ej. farmacia o licorería) cuando aplica. */
  emoji?: string;
  className?: string;
  emojiClassName?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [logoUrl]);

  const meta = MAP_PLACE_CATEGORY_META[category] ?? MAP_PLACE_CATEGORY_META.GENERAL;
  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#EDE4D7] ${className}`}
      style={{ backgroundColor: PLACE_CATEGORY_BG[category] ?? "#FAF7F2" }}
    >
      <span className={`leading-none ${emojiClassName}`}>{emoji || meta.emoji}</span>
      {logoUrl && !failed && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoUrl}
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full bg-white object-cover"
          onError={() => setFailed(true)}
        />
      )}
    </span>
  );
}
