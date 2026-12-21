"use client";

import { useState } from "react";
import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { Mail, ArrowLeft, CheckCircle2, AlertCircle, KeyRound, ExternalLink } from "lucide-react";

export default function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [debugUrl, setDebugUrl] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setDebugUrl(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo procesar la solicitud");
      }

      setMessage(data.message);
      if (data.resetUrl) {
        setDebugUrl(data.resetUrl);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo procesar la solicitud");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center space-y-3">
        <div className="flex justify-center">
          <Logo size="lg" href="/" />
        </div>

        <div>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900">
            Recuperar contraseña
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Te enviamos un enlace seguro por WhatsApp para crear una contraseña nueva
          </p>
        </div>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md px-4 sm:px-0">
        <div className="bg-white py-8 px-6 shadow-sm border border-slate-200/80 rounded-3xl sm:px-8 space-y-5 text-xs">
          {message && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">{message}</p>
                {debugUrl && (
                  <div className="pt-2">
                    <Link
                      href={debugUrl}
                      className="inline-flex items-center gap-1 font-bold text-emerald-900 underline bg-emerald-100/80 px-2.5 py-1 rounded-lg hover:bg-emerald-200"
                    >
                      <span>Abrir enlace de recuperación generado</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                )}
              </div>
            </div>
          )}

          {error && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="forgotIdentifier" className="font-semibold text-slate-700">
                WhatsApp o correo de tu cuenta
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  id="forgotIdentifier"
                  name="identifier"
                  type="text"
                  required
                  autoComplete="username"
                  placeholder="Ej: 71234567 o tu@correo.com"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                />
              </div>
              <p className="text-[11px] leading-relaxed text-slate-500">
                Si la cuenta tiene un WhatsApp registrado, recibirás un enlace de un solo uso
                que vence en 30 minutos. Si no llega, escríbenos al 57770679.
              </p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-4 rounded-xl transition-colors flex items-center justify-center gap-2 shadow-xs disabled:opacity-50"
            >
              <KeyRound className="w-4 h-4" />
              <span>{loading ? "Enviando enlace..." : "Enviar enlace por WhatsApp"}</span>
            </button>
          </form>

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-center">
            <Link
              href="/login?from=/pedir"
              className="inline-flex min-h-9 items-center gap-1.5 font-bold text-slate-600 hover:text-emerald-700 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Iniciar sesión</span>
            </Link>
            <Link
              href="/pedir"
              className="inline-flex min-h-9 items-center font-bold text-slate-600 hover:text-emerald-700 transition-colors"
            >
              Ir al catálogo
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-9 items-center font-bold text-slate-600 hover:text-emerald-700 transition-colors"
            >
              Inicio
            </Link>
            <Link
              href="/crm/login"
              className="inline-flex min-h-9 items-center font-bold text-slate-600 hover:text-emerald-700 transition-colors"
            >
              Acceso CRM
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
