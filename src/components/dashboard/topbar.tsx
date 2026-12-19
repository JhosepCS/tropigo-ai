"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Compass, UserRound } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { MasterAssistantSwitch } from "@/app/dashboard/master-switch";
import { getSectionByPath } from "@/lib/dashboard/sections";

interface TopbarProps {
  businessName: string;
  isWpConnected: boolean;
  isWebConnected: boolean;
  initialAssistantEnabled: boolean;
}

export function Topbar({
  businessName,
  isWpConnected,
  isWebConnected,
  initialAssistantEnabled,
}: TopbarProps) {
  const pathname = usePathname();
  const section = getSectionByPath(pathname);

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-light-outline-variant/70 bg-white/85 px-4 backdrop-blur-md transition-colors duration-200 dark:border-white/10 dark:bg-[#1B1020]/90 sm:px-6">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <Link
          href="/dashboard"
          className="hidden rounded-full border border-light-outline-variant bg-brand-pink-soft px-3 py-1.5 font-body text-[10px] font-black uppercase tracking-wider text-light-primary transition-colors hover:border-light-primary/30 sm:block"
        >
          CRM
        </Link>
        <ChevronRight className="hidden h-3.5 w-3.5 text-light-outline sm:block" />
        <div className="min-w-0">
          <p className="truncate font-body text-[10px] font-bold uppercase tracking-[0.14em] text-tropical-orange">
            {businessName}
          </p>
          <h1 className="truncate font-display text-sm font-bold tracking-tight text-light-on-surface dark:text-white">
            {section?.title || "Panel Principal"}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <div className="hidden items-center gap-2 xl:flex">
          <div className="flex items-center gap-1.5 rounded-full border border-light-outline-variant bg-light-surface-container-low px-2.5 py-1 text-light-on-surface-variant dark:border-white/10 dark:bg-white/[0.06] dark:text-dark-on-surface-variant">
            <span
              className={`h-2 w-2 rounded-full ${
                isWpConnected ? "animate-pulse bg-[#004D2E]" : "bg-[#C84B09]"
              }`}
            />
            <span className="font-body text-[10px] font-bold">
              WhatsApp: {isWpConnected ? "Conectado" : "Pendiente"}
            </span>
          </div>
          <div className="flex items-center gap-1.5 rounded-full border border-light-outline-variant bg-light-surface-container-low px-2.5 py-1 text-light-on-surface-variant dark:border-white/10 dark:bg-white/[0.06] dark:text-dark-on-surface-variant">
            <span
              className={`h-2 w-2 rounded-full ${
                isWebConnected ? "bg-[#004D2E]" : "bg-light-outline"
              }`}
            />
            <span className="font-body text-[10px] font-bold">Web: Activo</span>
          </div>
        </div>

        <Link
          href="/dashboard/guia"
          className="inline-flex items-center gap-1.5 rounded-full border border-light-outline-variant bg-light-surface-container-low px-3 py-2 font-body text-[11px] font-bold text-light-primary transition-colors hover:border-light-primary/30 hover:bg-brand-pink-soft dark:border-white/10 dark:bg-white/[0.06] dark:text-dark-primary dark:hover:bg-white/[0.1]"
        >
          <Compass className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Guía del CRM</span>
          <span className="sm:hidden">Guía</span>
        </Link>

        <Link
          href="/cuenta"
          title="Mi cuenta y contraseña"
          className="inline-flex items-center gap-1.5 rounded-full border border-light-outline-variant bg-light-surface-container-low px-3 py-2 font-body text-[11px] font-bold text-light-primary transition-colors hover:border-light-primary/30 hover:bg-brand-pink-soft dark:border-white/10 dark:bg-white/[0.06] dark:text-dark-primary dark:hover:bg-white/[0.1]"
        >
          <UserRound className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Mi cuenta</span>
        </Link>

        <ThemeToggle />

        <MasterAssistantSwitch initialEnabled={initialAssistantEnabled} />
      </div>
    </header>
  );
}
