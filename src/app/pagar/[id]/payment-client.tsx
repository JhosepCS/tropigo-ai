"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  ExternalLink,
  Loader2,
  Lock,
  QrCode,
  ShieldCheck,
  Smartphone,
  Wallet,
} from "lucide-react";
import {
  paymentMethodCode,
  type PublicPaymentMethod,
} from "@/lib/payments/types";

interface PaymentData {
  id: string;
  kind: "ORDER" | "RIDE";
  code: string;
  amount: number;
  paymentMethod: string;
  paymentStatus: string;
  status: string;
  subtitle: string;
}

function typeIcon(type: PublicPaymentMethod["type"]) {
  if (type === "CASH") return <Wallet className="h-3.5 w-3.5" aria-hidden="true" />;
  if (type === "QR") return <QrCode className="h-3.5 w-3.5" aria-hidden="true" />;
  if (type === "BANK") return <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />;
  return <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />;
}

export function PaymentClient({
  payment,
  methods,
}: {
  payment: PaymentData;
  methods: PublicPaymentMethod[];
}) {
  const [selectedId, setSelectedId] = useState(() => {
    const preferred = methods.find(
      (method) => paymentMethodCode(method) === payment.paymentMethod
    );
    return (
      preferred?.id ||
      methods.find((method) => method.type !== "CASH")?.id ||
      methods[0]?.id ||
      ""
    );
  });
  const [reference, setReference] = useState("");
  const [reporting, setReporting] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(
    null
  );
  const [copied, setCopied] = useState<string | null>(null);

  const selected = methods.find((method) => method.id === selectedId) || null;
  const isPaid = payment.paymentStatus === "PAGADO_VERIFICADO";
  const isCancelled = payment.status === "CANCELADO";
  const isCash = selected?.type === "CASH";

  const copy = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      setCopied(null);
    }
  };

  const reportPayment = async () => {
    if (!selected) return;
    setReporting(true);
    setMessage(null);
    try {
      const res = await fetch("/api/public/payments/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(payment.kind === "ORDER"
            ? { orderId: payment.id }
            : { tripId: payment.id }),
          methodId: selected.id,
          reference,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "No se pudo reportar el pago.");
      }
      setMessage({ type: "ok", text: data?.message || "Pago reportado." });
    } catch (error: any) {
      setMessage({
        type: "error",
        text: error?.message || "No se pudo reportar el pago.",
      });
    } finally {
      setReporting(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#FAF7F2] px-4 py-6 text-[#2A1B2C] sm:py-10">
      <div className="mx-auto max-w-2xl space-y-4">
        <header className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#F5C22B] text-[12px] font-bold text-[#402B42]">
              TG
            </span>
            <span className="font-display text-[15px] font-bold tracking-tight text-[#2A1B2C]">
              TropiGO
            </span>
          </Link>
          <span className="shrink-0 rounded-full border border-[#EDE4D7] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#7A6A75]">
            Pago seguro
          </span>
        </header>

        <div>
          <h1 className="font-display text-[24px] font-bold leading-tight tracking-tight text-[#2A1B2C]">
            Pago de tu {payment.kind === "ORDER" ? "pedido" : "carrera"}
          </h1>
          <p className="mt-1 text-[13px] leading-snug text-[#7A6A75]">
            Elige el método, escanea el QR y reporta el pago. Un operador lo verificará.
          </p>
        </div>

        <section className="rounded-2xl border border-[#EDE4D7] bg-white p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-[15px] font-bold text-[#2A1B2C]">{payment.code}</p>
              <p className="mt-0.5 text-[12px] leading-snug text-[#7A6A75]">{payment.subtitle}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7A6A75]">
                Total
              </p>
              <p className="font-display text-[24px] font-bold tabular-nums leading-tight text-[#004D2E]">
                {payment.amount.toFixed(2)} Bs.
              </p>
            </div>
          </div>

          {isPaid ? (
            <div
              role="status"
              className="mt-4 flex items-start gap-2 rounded-xl border border-[#CBE3D4] bg-[#EAF3EC] px-3 py-3 text-[12.5px] font-semibold text-[#004D2E]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Este pago ya fue verificado por TropiGO. ¡Gracias!</span>
            </div>
          ) : isCancelled ? (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-[#F3C9BF] bg-[#FDF0EC] px-3 py-3 text-[12.5px] font-semibold text-[#A22A1A]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Este servicio fue cancelado. No realices ningún pago.</span>
            </div>
          ) : (
            <p className="mt-4 text-[12px] leading-relaxed text-[#7A6A75]">
              Estado actual del pago:{" "}
              <strong className="font-semibold text-[#2A1B2C]">{payment.paymentStatus}</strong>. Si
              ya pagaste, reporta el número de transacción para acelerar la verificación.
            </p>
          )}
        </section>

        {!isPaid && !isCancelled && (
          <>
            <section className="rounded-2xl border border-[#EDE4D7] bg-white p-4 sm:p-5">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7A6A75]">
                1. Elige cómo pagar
              </h2>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {methods.map((method) => {
                  const active = method.id === selectedId;
                  return (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(method.id);
                        setMessage(null);
                      }}
                      aria-pressed={active}
                      className={`flex min-h-[76px] flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2 ${
                        active
                          ? "border-[#004D2E] bg-[#EAF3EC]"
                          : "border-[#EDE4D7] bg-[#FAF7F2] hover:border-[#D8CEC4]"
                      }`}
                    >
                      <span className="text-base" aria-hidden="true">
                        {method.emoji}
                      </span>
                      <span className="text-[12.5px] font-bold leading-tight text-[#2A1B2C]">
                        {method.label}
                      </span>
                      <span className="flex items-center gap-1 text-[11px] font-semibold text-[#7A6A75]">
                        {typeIcon(method.type)}
                        {method.type === "CASH"
                          ? "Efectivo"
                          : method.type === "QR"
                          ? "QR"
                          : method.type === "BANK"
                          ? "Banco"
                          : "Billetera"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {selected && (
              <section className="rounded-2xl border border-[#EDE4D7] bg-white p-4 sm:p-5">
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7A6A75]">
                  2. Paga con {selected.label}
                </h2>

                {isCash ? (
                  <div className="mt-3 rounded-xl border border-[#CBE3D4] bg-[#EAF3EC] px-4 py-4 text-[12.5px] text-[#004D2E]">
                    <p className="text-[14px] font-bold">Paga en efectivo al recibir</p>
                    <p className="mt-1 leading-relaxed text-[#3B5B4B]">{selected.instructions}</p>
                    <p className="mt-2 font-display text-[21px] font-bold tabular-nums">
                      {payment.amount.toFixed(2)} Bs.
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 space-y-4">
                    {selected.qrUrl ? (
                      <div className="flex flex-col items-center gap-2 rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] p-4">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={selected.qrUrl}
                          alt={`QR de pago ${selected.label}`}
                          className="h-56 w-56 rounded-xl border border-[#EDE4D7] bg-white object-contain p-2"
                        />
                        <a
                          href={selected.qrUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-[12px] font-bold text-[#004D2E] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2"
                        >
                          Abrir QR en tamaño completo
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      </div>
                    ) : (
                      <div className="flex items-start gap-2 rounded-xl border border-[#F3E2A8] bg-[#FDF2CC] px-3 py-3 text-[12px] text-[#7A5200]">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>
                          El QR de {selected.label} aún no fue cargado por el negocio.
                          Usa los datos de cuenta o paga en efectivo.
                        </span>
                      </div>
                    )}

                    {(selected.accountName || selected.accountNumber) && (
                      <div className="space-y-3 rounded-xl border border-[#EDE4D7] px-3 py-3">
                        {selected.accountName && (
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                              Titular
                            </p>
                            <p className="mt-0.5 text-[13px] font-bold text-[#2A1B2C]">
                              {selected.accountName}
                            </p>
                          </div>
                        )}
                        {selected.accountNumber && (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                                Cuenta / celular
                              </p>
                              <p className="mt-0.5 break-all font-mono text-[13px] font-bold text-[#2A1B2C]">
                                {selected.accountNumber}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                copy(selected.accountNumber, selected.id)
                              }
                              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#EDE4D7] bg-white px-3 text-[12px] font-bold text-[#2A1B2C] transition-colors hover:bg-[#FAF7F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2"
                            >
                              {copied === selected.id ? (
                                <Check className="h-3.5 w-3.5 text-[#004D2E]" aria-hidden="true" />
                              ) : (
                                <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              {copied === selected.id ? "Copiado" : "Copiar"}
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    <p className="text-[12px] leading-relaxed text-[#7A6A75]">
                      {selected.instructions}
                    </p>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="payment-reference"
                        className="block text-[11.5px] font-semibold text-[#2A1B2C]"
                      >
                        3. Número de transacción o comprobante (opcional)
                      </label>
                      <input
                        id="payment-reference"
                        value={reference}
                        onChange={(event) => setReference(event.target.value)}
                        placeholder="Ej: 123456789"
                        maxLength={160}
                        className="min-h-11 w-full rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] px-3 py-2.5 text-[13px] text-[#2A1B2C] placeholder:text-[#9A8C95] focus:border-[#004D2E] focus:outline-none focus:ring-2 focus:ring-[#004D2E]/25"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={reportPayment}
                      disabled={reporting}
                      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-4 text-[13px] font-bold text-white transition-colors hover:bg-[#003B23] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
                    >
                      {reporting ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      )}
                      {reporting ? "Reportando..." : "Ya pagué, reportar pago"}
                    </button>
                  </div>
                )}
              </section>
            )}

            {message && (
              <div
                role={message.type === "ok" ? "status" : "alert"}
                className={`flex items-start gap-2 rounded-xl border px-3 py-3 text-[12.5px] font-semibold ${
                  message.type === "ok"
                    ? "border-[#CBE3D4] bg-[#EAF3EC] text-[#004D2E]"
                    : "border-[#F3C9BF] bg-[#FDF0EC] text-[#A22A1A]"
                }`}
              >
                {message.type === "ok" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>{message.text}</span>
              </div>
            )}
          </>
        )}

        <div className="flex items-start gap-2 rounded-2xl border border-[#EDE4D7] bg-white px-3 py-3 text-[11.5px] leading-relaxed text-[#7A6A75]">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#004D2E]" aria-hidden="true" />
          <span>
            TropiGO nunca te pedirá contraseñas, datos de tarjeta ni códigos de
            seguridad. Solo muestra el QR o los datos de cuenta del negocio.
          </span>
        </div>

        <p className="pb-6 text-center text-[11px] text-[#7A6A75]">
          TropiGO Ivirgarzama · Trópico de Cochabamba, Bolivia
        </p>
      </div>
    </main>
  );
}
