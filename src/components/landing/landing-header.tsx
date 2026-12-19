"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronDown,
  LayoutDashboard,
  LogIn,
  MapPin,
  Menu,
  MessageCircle,
  ShoppingBag,
  X,
} from "lucide-react";

const NAV_LINKS = [
  { label: "Comida", href: "/#comercios" },
  { label: "Mandados", href: "/#servicios" },
  { label: "Mototaxi", href: "/#transporte" },
  { label: "Cobertura", href: "/#cobertura" },
  { label: "Ayuda", href: "/#preguntas" },
];

export function LandingHeader({
  phone,
  isLoggedIn,
  deliveryFee,
}: {
  phone: string;
  isLoggedIn: boolean;
  deliveryFee: number;
}) {
  const [open, setOpen] = useState(false);
  const whatsapp = `https://wa.me/${phone.replace(/[^0-9]/g, "")}`;

  return (
    <>
      {/* Barra de anuncio */}
      <div className="bg-[#402B42] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-1.5 text-[11px] font-semibold">
          <p className="flex items-center gap-1.5">
            <ShoppingBag className="h-3.5 w-3.5 text-[#F5C22B]" aria-hidden="true" />
            Delivery desde Bs. {deliveryFee.toFixed(0)} · Mandados y mototaxi en
            Ivirgarzama
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link
              href="/cuenta"
              className="flex items-center gap-1.5 text-[#F4ECF5] transition-colors hover:text-white"
            >
              Mi cuenta
            </Link>
            <Link
              href="/forgot-password"
              className="flex items-center gap-1.5 text-[#F4ECF5] transition-colors hover:text-white"
            >
              Recuperar contraseña
            </Link>
            <a
              href={whatsapp}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 text-[#F4ECF5] transition-colors hover:text-white"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              WhatsApp oficial: {phone}
            </a>
          </div>
        </div>
      </div>

      <header className="sticky top-0 z-50 border-b border-[#EDE4D7] bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4">
          {/* Marca */}
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F5C22B] font-display text-[15px] font-bold text-[#402B42]">
              TG
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="font-display text-[17px] font-bold tracking-tight text-[#2A1B2C]">
                  TropiGO
                </span>
                <span className="rounded-full bg-[#F4ECF5] px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#573B59]">
                  Bolivia
                </span>
              </div>
              <p className="text-[11px] font-medium text-[#7A6A75]">
                Movemos el Trópico
              </p>
            </div>
          </Link>

          {/* Ubicación */}
          <a
            href="/#cobertura"
            className="hidden items-center gap-2 rounded-full border border-[#EDE4D7] bg-[#FAF7F2] px-3 py-2 text-[12px] font-semibold text-[#7A6A75] transition-colors hover:text-[#2A1B2C] lg:flex"
          >
            <MapPin className="h-3.5 w-3.5 text-[#004D2E]" aria-hidden="true" />
            <span>Ivirgarzama, Trópico de Cochabamba</span>
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          {/* Navegación escritorio */}
          <nav className="hidden items-center gap-1 xl:flex" aria-label="Navegación principal">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="rounded-lg px-3 py-2 text-[13px] font-semibold text-[#2A1B2C] transition-colors hover:bg-[#FAF7F2] hover:text-[#402B42]"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Acciones */}
          <div className="flex items-center gap-2">
            <Link
              href={isLoggedIn ? "/dashboard" : "/login"}
              className="hidden min-h-11 items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold text-[#2A1B2C] transition-colors hover:bg-[#FAF7F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2 sm:flex"
            >
              {isLoggedIn ? (
                <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              ) : (
                <LogIn className="h-4 w-4" aria-hidden="true" />
              )}
              {isLoggedIn ? "Ir al panel" : "Ingresar"}
            </Link>

            <Link
              href="/pedir"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#F5C22B] px-3.5 text-[13px] font-bold text-[#402B42] transition-colors hover:bg-[#F0B914] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#402B42] focus-visible:ring-offset-2"
            >
              Pedir ahora
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>

            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              aria-label={open ? "Cerrar menú" : "Abrir menú"}
              aria-expanded={open}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#EDE4D7] text-[#2A1B2C] transition-colors hover:bg-[#FAF7F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2 xl:hidden"
            >
              {open ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Menú móvil */}
        {open && (
          <div className="border-t border-[#EDE4D7] bg-white px-4 pb-4 pt-2 xl:hidden">
            <nav className="grid gap-0.5" aria-label="Navegación móvil">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="flex min-h-12 items-center rounded-xl px-3 text-[14px] font-semibold text-[#2A1B2C] transition-colors hover:bg-[#FAF7F2]"
                >
                  {link.label}
                </a>
              ))}
            </nav>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Link
                href={isLoggedIn ? "/dashboard" : "/login"}
                onClick={() => setOpen(false)}
                className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] px-3 text-[13px] font-bold text-[#2A1B2C]"
              >
                {isLoggedIn ? "Ir al panel" : "Ingresar"}
              </Link>
              <Link
                href="/cuenta"
                onClick={() => setOpen(false)}
                className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] px-3 text-[13px] font-bold text-[#2A1B2C]"
              >
                Mi cuenta
              </Link>
              <Link
                href="/forgot-password"
                onClick={() => setOpen(false)}
                className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] px-3 text-[13px] font-bold text-[#2A1B2C]"
              >
                Recuperar contraseña
              </Link>
              <a
                href={whatsapp}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-[#004D2E] px-3 text-[13px] font-bold text-white"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                WhatsApp
              </a>
            </div>
          </div>
        )}
      </header>
    </>
  );
}
