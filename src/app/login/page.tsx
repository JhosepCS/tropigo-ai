import { Suspense } from "react";
import Link from "next/link";
import { Bike, Gift, MapPin, ShoppingBag } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Iniciar sesión | TropiGO",
  description:
    "Ingresa a tu cuenta TropiGO para pedir delivery, mandados y mototaxi en Ivirgarzama y sumar sellos.",
};

export default function CustomerLoginPage() {
  return (
    <div className="min-h-screen bg-[#FBF7F1]">
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-10 sm:px-6">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <Logo size="lg" href="/" />
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#2A1B2C]">
              Tu cuenta TropiGO
            </h1>
            <p className="flex items-center justify-center gap-1.5 text-xs font-medium text-[#5A3E4F]">
              <MapPin className="h-3.5 w-3.5 text-[#54801A]" aria-hidden="true" />
              <span>Ivirgarzama · Delivery, mandados y mototaxi</span>
            </p>
          </div>
        </div>

        <div className="rounded-3xl border border-[#EDE4D7] bg-white p-5 shadow-[0_1px_2px_rgba(40,1,25,0.04),0_20px_50px_-32px_rgba(40,1,25,0.35)] sm:p-7">
          <div className="mb-5 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#54801A]">
              Bienvenido de vuelta
            </span>
            <h2 className="font-display text-xl font-bold tracking-tight text-[#2A1B2C]">
              Inicia sesión
            </h2>
            <p className="text-xs leading-relaxed text-[#5A3E4F]">
              Usa el celular o correo con el que creaste tu cuenta.
            </p>
          </div>

          <Suspense
            fallback={
              <div className="space-y-3" aria-hidden="true">
                <div className="h-12 animate-pulse rounded-2xl bg-[#F2E9DF]" />
                <div className="h-12 animate-pulse rounded-2xl bg-[#F2E9DF]" />
                <div className="h-12 animate-pulse rounded-2xl bg-[#E3EBDD]" />
              </div>
            }
          >
            <LoginForm />
          </Suspense>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2 text-center text-[11px] font-semibold text-[#5A3E4F]">
          <Link
            href="/pedir"
            className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl border border-[#EDE4D7] bg-white px-2 py-2 transition-colors hover:border-[#C9D9BE] hover:text-[#004D2E]"
          >
            <ShoppingBag className="h-4 w-4 text-[#004D2E]" aria-hidden="true" />
            <span>Pedir comida</span>
          </Link>
          <Link
            href="/pedir?tab=mototaxi"
            className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl border border-[#EDE4D7] bg-white px-2 py-2 transition-colors hover:border-[#C9D9BE] hover:text-[#004D2E]"
          >
            <Bike className="h-4 w-4 text-[#004D2E]" aria-hidden="true" />
            <span>Pedir mototaxi</span>
          </Link>
          <Link
            href="/fidelidad"
            className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl border border-[#EDE4D7] bg-white px-2 py-2 transition-colors hover:border-[#C9D9BE] hover:text-[#004D2E]"
          >
            <Gift className="h-4 w-4 text-[#004D2E]" aria-hidden="true" />
            <span>Mis sellos</span>
          </Link>
        </div>

        <p className="mt-5 text-center text-xs font-semibold text-[#5A3E4F]">
          <Link href="/" className="inline-flex min-h-11 items-center hover:text-[#004D2E]">
            Volver al inicio
          </Link>
        </p>
      </div>
    </div>
  );
}
