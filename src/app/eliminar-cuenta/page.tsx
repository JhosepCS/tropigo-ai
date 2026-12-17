import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, MessageCircle, ShieldCheck, Trash2 } from "lucide-react";

export const metadata: Metadata = {
  title: "Eliminar mi cuenta",
  description:
    "Cómo eliminar tu cuenta de TropiGO y qué datos se borran o se conservan anonimizados.",
};

const SUPPORT_WHATSAPP =
  "https://wa.me/59157770679?text=Hola%20TropiGO%2C%20quiero%20eliminar%20mi%20cuenta";

export default function EliminarCuentaPage() {
  return (
    <div className="min-h-screen bg-[#FBF7F1] text-[#2A1B2C]">
      <header className="border-b border-[#EDE4D7] bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-lg font-display text-[15px] font-bold tracking-tight text-[#2A1B2C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E]"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F5C22B] text-[12px] font-bold text-[#402B42]">
              TG
            </span>
            TropiGO
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold text-[#5F4B66] transition-colors hover:bg-[#FAF7F2] hover:text-[#2A1B2C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver al inicio
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="inline-flex items-center gap-2 rounded-full bg-[#FBEBE8] px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#A22A1A]">
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          Privacidad y control
        </div>
        <h1 className="mt-4 font-display text-3xl font-bold leading-tight tracking-tight text-[#1E1620] sm:text-4xl">
          Eliminar mi cuenta
        </h1>
        <p className="mt-3 text-[14px] leading-relaxed text-[#5F4B66]">
          Puedes dar de baja tu cuenta de TropiGO en cualquier momento desde la
          app o la web. La baja es definitiva y no requiere justificar el motivo.
        </p>

        <section className="mt-8 rounded-2xl border border-[#EDE4D7] bg-white p-5 sm:p-6">
          <h2 className="font-display text-lg font-bold text-[#1E1620]">
            Desde la app o la web (recomendado)
          </h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-[13.5px] leading-relaxed text-[#5F4B66]">
            <li>
              Inicia sesión con tu cuenta de cliente y abre{" "}
              <Link
                href="/pedir"
                className="font-semibold text-[#004D2E] underline-offset-2 hover:underline"
              >
                TropiGO → Mi perfil
              </Link>
              .
            </li>
            <li>
              Toca <strong className="text-[#2A1B2C]">Eliminar mi cuenta</strong>.
            </li>
            <li>
              Escribe <strong className="text-[#2A1B2C]">ELIMINAR</strong> y
              confirma. La sesión se cierra de inmediato.
            </li>
          </ol>
          <p className="mt-3 text-[12.5px] leading-relaxed text-[#7A6A75]">
            Si tienes un pedido o una carrera en curso, primero debes terminarlo
            o cancelarlo para poder eliminar la cuenta.
          </p>
        </section>

        <section className="mt-5 rounded-2xl border border-[#EDE4D7] bg-white p-5 sm:p-6">
          <h2 className="font-display text-lg font-bold text-[#1E1620]">
            Si no puedes ingresar a tu cuenta
          </h2>
          <p className="mt-3 text-[13.5px] leading-relaxed text-[#5F4B66]">
            Escríbenos al WhatsApp 57770679 desde el mismo número registrado e
            indica que quieres eliminar tu cuenta. Verificaremos tu identidad
            antes de procesar la solicitud.
          </p>
          <a
            href={SUPPORT_WHATSAPP}
            target="_blank"
            rel="noreferrer"
            className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-5 text-[13px] font-bold text-white transition-colors hover:bg-[#003B23] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            Escribir a TropiGO
          </a>
        </section>

        <section className="mt-5 rounded-2xl border border-[#D8E6DC] bg-[#EAF3EC] p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#004D2E]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#004D2E]">
                Qué borramos y qué conservamos
              </h2>
              <div className="mt-3 space-y-2 text-[13px] leading-relaxed text-[#2F5B44]">
                <p>
                  <strong>Se borra:</strong> nombre, teléfono, correo,
                  direcciones, ubicaciones guardadas, conversaciones, memoria de
                  preferencias, sellos, premios, foto de cuenta y sesiones
                  activas. También eliminamos tu usuario de autenticación por
                  correo si existía.
                </p>
                <p>
                  <strong>Se conserva anonimizado:</strong> el registro de
                  pedidos y carreras cerradas (montos, productos, fechas y
                  estados) sin dirección, teléfono ni nombre, por obligaciones
                  contables y para resolver disputas.
                </p>
              </div>
            </div>
          </div>
        </section>

        <div className="mt-8 border-t border-[#EDE4D7] pt-5 text-center text-[12px] text-[#7A6A75]">
          <Link
            href="/privacidad"
            className="font-semibold text-[#402B42] underline-offset-2 hover:underline"
          >
            Términos y privacidad
          </Link>
          <span className="mx-2">·</span>
          <Link
            href="/pedir"
            className="font-semibold text-[#402B42] underline-offset-2 hover:underline"
          >
            Pedir en TropiGO
          </Link>
        </div>
      </main>
    </div>
  );
}
