"use client";

import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { Lock, CheckCircle2, AlertCircle, ArrowRight } from "lucide-react";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const tokenFromUrl = searchParams.get("token") || "";

  const [token, setToken] = useState(tokenFromUrl);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);

    if (newPassword.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    if (!token.trim()) {
      setError("El token de recuperación es obligatorio.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.trim(), newPassword }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo actualizar la contraseña.");
      }

      setMessage(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar la contraseña.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white py-8 px-6 shadow-sm border border-slate-200/80 rounded-3xl sm:px-8 space-y-5 text-xs">
      {message ? (
        <div className="space-y-4 text-center py-4">
          <div className="w-12 h-12 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-black text-slate-900">
              ¡Contraseña restablecida!
            </h3>
            <p className="text-slate-600">{message}</p>
            <p className="text-[11px] text-slate-500">
              Por seguridad cerramos todas las sesiones abiertas de tu cuenta.
            </p>
          </div>
          <div className="flex flex-col gap-2 pt-2">
            <Link
              href="/login?from=/pedir&notice=password_reset"
              className="w-full inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-4 rounded-xl transition-colors shadow-xs"
            >
              <span>Iniciar sesión con mi nueva contraseña</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/crm/login?notice=password_reset"
              className="w-full inline-flex items-center justify-center gap-2 border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold py-2.5 px-4 rounded-xl transition-colors"
            >
              <span>Soy del equipo, comercio o rider: entrar al CRM</span>
            </Link>
            <div className="flex items-center justify-center gap-4 text-[11.5px] font-bold text-slate-600">
              <Link href="/pedir" className="inline-flex min-h-9 items-center hover:text-emerald-700">
                Ir al catálogo
              </Link>
              <Link href="/" className="inline-flex min-h-9 items-center hover:text-emerald-700">
                Inicio
              </Link>
            </div>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {!tokenFromUrl && !token.trim() && (
            <div className="p-3.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl text-[11.5px] leading-relaxed">
              Abre el enlace que te enviamos por WhatsApp o pega aquí el token.
              También puedes{" "}
              <Link href="/forgot-password" className="font-bold underline">
                solicitar un enlace nuevo
              </Link>
              .
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl space-y-2"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{error}</span>
              </div>
              <p className="text-[11px] leading-relaxed text-rose-700">
                Los enlaces vencen a los 30 minutos y solo pueden usarse una vez.
              </p>
              <Link
                href="/forgot-password"
                className="inline-flex font-bold text-rose-900 underline"
              >
                Solicitar un enlace nuevo
              </Link>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="resetToken" className="font-semibold text-slate-700">
              Token de recuperación
            </label>
            <input
              id="resetToken"
              type="text"
              required
              placeholder="Pega aquí el código o token"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-mono text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="newPassword" className="font-semibold text-slate-700">
              Nueva contraseña
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                id="newPassword"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                placeholder="Mínimo 8 caracteres"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="confirmPassword" className="font-semibold text-slate-700">
              Confirmar nueva contraseña
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                id="confirmPassword"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                placeholder="Repite la contraseña"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-4 rounded-xl transition-colors flex items-center justify-center gap-2 shadow-xs disabled:opacity-50"
            >
              <span>{loading ? "Actualizando..." : "Guardar nueva contraseña"}</span>
            </button>
          </div>
        </form>
      )}

      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-center text-[11.5px] font-bold">
        <Link href="/forgot-password" className="text-slate-600 hover:text-emerald-700">
          Pedir otro enlace
        </Link>
        <Link href="/login" className="text-slate-600 hover:text-emerald-700">
          Iniciar sesión
        </Link>
        <Link href="/crm/login" className="text-slate-600 hover:text-emerald-700">
          Acceso CRM
        </Link>
        <Link href="/" className="text-slate-600 hover:text-emerald-700">
          Inicio
        </Link>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center space-y-3">
        <div className="flex justify-center">
          <Logo size="lg" href="/" />
        </div>

        <div>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900">
            Nueva Contraseña
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Ingresa tu nueva clave de acceso para asegurar tu cuenta en TropiGO
          </p>
        </div>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md px-4 sm:px-0">
        <Suspense fallback={<div className="p-8 text-center text-xs text-slate-400">Cargando...</div>}>
          <ResetPasswordForm />
        </Suspense>
      </div>
    </div>
  );
}
