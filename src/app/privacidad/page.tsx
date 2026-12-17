import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, MessageCircle, ShieldCheck } from "lucide-react";

export const metadata: Metadata = {
  title: "Términos y privacidad",
  description:
    "Cómo TropiGO usa tus datos, ubicación y pedidos por WhatsApp, y las condiciones del servicio en Ivirgarzama.",
};

const SUPPORT_WHATSAPP = "https://wa.me/59157770679";

const SECTIONS = [
  {
    title: "1. Quiénes somos",
    body: [
      "TropiGO es una plataforma de delivery, mandados y mototaxi que opera en Ivirgarzama y localidades del Trópico de Cochabamba, Bolivia. Atendemos pedidos por WhatsApp y a través de la app web y Android.",
      "Para consultas sobre esta política, tus datos o el servicio, escríbenos al WhatsApp 57770679.",
    ],
  },
  {
    title: "2. Datos que recopilamos",
    body: [
      "Datos de contacto e identificación: nombre, número de WhatsApp, correo electrónico cuando lo registras y datos de verificación de tu cuenta.",
      "Datos de pedidos y entregas: comercio, productos, montos, método de pago (efectivo o QR), dirección de entrega, punto de referencia y notas que decidas compartir.",
      "Ubicación: si autorizas el GPS, guardamos la ubicación de entrega o de recogida para calcular tarifas, mostrar el seguimiento y coordinar al repartidor. Los repartidores comparten su ubicación solo mientras están en línea.",
      "Datos técnicos: información básica de tu dispositivo, navegador, registros de errores y uso necesarios para mantener la seguridad y mejorar la velocidad de la app.",
    ],
  },
  {
    title: "3. Para qué usamos tus datos",
    body: [
      "Para crear tu cuenta, cotizar y registrar pedidos, coordinar la cocina y al repartidor, procesar pagos en efectivo o con QR y avisarte del estado de tu pedido por WhatsApp o dentro de la app.",
      "Para aplicar sellos y premios del programa de fidelidad, atender reclamos y dar soporte.",
      "Para prevenir fraude, abuso de promociones y accesos no autorizados a los paneles de comercios y repartidores.",
    ],
  },
  {
    title: "4. WhatsApp y servicios de terceros",
    body: [
      "Cuando escribes por WhatsApp, los mensajes pasan por los servidores de WhatsApp/Meta, que aplican sus propias políticas de privacidad. TropiGO recibe y guarda esos mensajes para responder, tomar pedidos y dar seguimiento.",
      "Usamos proveedores de infraestructura, base de datos e inteligencia artificial para operar la plataforma. No vendemos tus datos personales a terceros.",
      "Los pagos con QR se procesan en la entidad o billetera que corresponda al código mostrado; TropiGO no almacena contraseñas ni datos completos de tarjetas.",
    ],
  },
  {
    title: "5. Cuánto tiempo conservamos la información",
    body: [
      "Conservamos los datos de tu cuenta y el historial de pedidos mientras tu cuenta esté activa o durante el tiempo necesario para fines operativos, contables, de fidelidad y para atender reclamos. Luego se eliminan o anonimizan cuando ya no son necesarios.",
    ],
  },
  {
    title: "6. Tus derechos",
    body: [
      "Puedes pedir acceso, actualización o corrección de tus datos, o eliminar tu cuenta directamente desde la app en Perfil → Eliminar mi cuenta. También puedes solicitar la baja escribiendo al WhatsApp 57770679 desde el mismo número registrado. La solicitud web está disponible en tropigo-ai.vercel.app/eliminar-cuenta.",
      "Al eliminar tu cuenta borramos tus datos personales, direcciones, conversaciones y preferencias. Los pedidos y carreras cerrados se conservan anonimizados por obligaciones contables o para resolver disputas pendientes.",
    ],
  },
  {
    title: "7. Seguridad",
    body: [
      "Aplicamos control de acceso por roles, cifrado de credenciales sensibles en el servidor, conexiones HTTPS y aislamiento de la base de datos. Ningún sistema es infalible: si detectas un uso indebido de tu cuenta, avísanos de inmediato.",
    ],
  },
  {
    title: "8. Condiciones del servicio",
    body: [
      "Los precios de productos, envíos y carreras se muestran antes de confirmar y se recalculan en el servidor al crear el pedido. El pago en efectivo se realiza al recibir el pedido o al completar la carrera, salvo indicación distinta en la app.",
      "Los pedidos pueden cancelarse antes de que la cocina los confirme o antes de que el repartidor salga. Una vez en preparación o en ruta, la cancelación queda sujeta a revisión con el comercio y TropiGO.",
      "Los comercios son responsables de la preparación y disponibilidad de sus productos. TropiGO coordina el despacho y el seguimiento, y atiende de inmediato cualquier problema de entrega por WhatsApp.",
    ],
  },
  {
    title: "9. Menores de edad",
    body: [
      "El servicio está dirigido a personas con capacidad para contratar. Si un menor realiza un pedido, debe hacerlo con autorización de su padre, madre o tutor.",
    ],
  },
  {
    title: "10. Cambios en esta política",
    body: [
      "Podemos actualizar este documento para reflejar cambios en la operación o en la ley. Publicaremos la versión vigente en esta misma página con su fecha de actualización.",
    ],
  },
];

export default function PrivacidadPage() {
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
        <div className="inline-flex items-center gap-2 rounded-full bg-[#EAF3EC] px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#004D2E]">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Información legal
        </div>
        <h1 className="mt-4 font-display text-3xl font-bold leading-tight tracking-tight text-[#1E1620] sm:text-4xl">
          Términos y privacidad
        </h1>
        <p className="mt-2 text-[13px] font-semibold text-[#7A6A75]">
          Última actualización: 16 de diciembre de 2026 · Ivirgarzama, Cochabamba, Bolivia
        </p>
        <p className="mt-5 text-[14px] leading-relaxed text-[#5F4B66]">
          En TropiGO queremos que sepas exactamente qué datos usamos para llevar
          tu pedido o tu carrera y cuáles son las reglas del servicio. Si tienes
          dudas, escríbenos por WhatsApp y te respondemos.
        </p>

        <div className="mt-8 space-y-6">
          {SECTIONS.map((section) => (
            <section
              key={section.title}
              className="rounded-2xl border border-[#EDE4D7] bg-white p-5 sm:p-6"
            >
              <h2 className="font-display text-lg font-bold leading-snug text-[#1E1620]">
                {section.title}
              </h2>
              <div className="mt-3 space-y-3">
                {section.body.map((paragraph) => (
                  <p
                    key={paragraph}
                    className="text-[13.5px] leading-relaxed text-[#5F4B66]"
                  >
                    {paragraph}
                  </p>
                ))}
              </div>
            </section>
          ))}
        </div>

        <div className="mt-8 rounded-2xl border border-[#D8E6DC] bg-[#EAF3EC] p-5 sm:flex sm:items-center sm:justify-between sm:gap-4">
          <div>
            <p className="font-display text-base font-bold text-[#004D2E]">
              ¿Preguntas sobre tus datos?
            </p>
            <p className="mt-1 text-[13px] leading-relaxed text-[#2F5B44]">
              Escríbenos al WhatsApp 57770679 desde tu número registrado.
            </p>
          </div>
          <a
            href={SUPPORT_WHATSAPP}
            target="_blank"
            rel="noreferrer"
            className="mt-4 inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-5 text-[13px] font-bold text-white transition-colors hover:bg-[#003B23] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2 sm:mt-0"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            Escribir a TropiGO
          </a>
        </div>

        <div className="mt-8 border-t border-[#EDE4D7] pt-5 text-center text-[12px] text-[#7A6A75]">
          <Link
            href="/"
            className="font-semibold text-[#402B42] underline-offset-2 hover:underline"
          >
            Inicio
          </Link>
          <span className="mx-2">·</span>
          <Link
            href="/pedir"
            className="font-semibold text-[#402B42] underline-offset-2 hover:underline"
          >
            Pedir en TropiGO
          </Link>
          <span className="mx-2">·</span>
          <Link
            href="/eliminar-cuenta"
            className="font-semibold text-[#402B42] underline-offset-2 hover:underline"
          >
            Eliminar mi cuenta
          </Link>
        </div>
      </main>
    </div>
  );
}
