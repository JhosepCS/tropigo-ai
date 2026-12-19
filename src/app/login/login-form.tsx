"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Lock, Mail, ArrowRight, AlertCircle, ShieldCheck, Info } from "lucide-react";

/** Solo rutas internas: evita redirecciones abiertas con `?from=`. */
function sanitizeFrom(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  if (trimmed.includes("\\") || /[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  if (trimmed.startsWith("/api/")) return null;
  return trimmed;
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromParam = sanitizeFrom(searchParams.get("from"));
  const errorParam = searchParams.get("error");
  const noticeParam = searchParams.get("notice");
  const noticeMessage =
    noticeParam === "logged_out"
      ? "Cerraste sesión correctamente."
      : noticeParam === "expired"
      ? "Tu sesión venció. Inicia sesión nuevamente para continuar."
      : noticeParam === "password_reset"
      ? "Tu contraseña se actualizó correctamente. Ya puedes iniciar sesión."
      : null;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(
    errorParam === "unauthorized"
      ? "Tu rol de usuario no tiene autorización para acceder a esa sección."
      : null
  );
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Credenciales incorrectas o usuario no encontrado");
      }

      // Guardar token en localStorage como respaldo para APIs externas
      if (data.token) {
        try {
          localStorage.setItem("tropigo_token", data.token);
        } catch {}
      }

      const userRole = data.user?.role;
      let targetUrl = "/dashboard";

      if (fromParam) {
        targetUrl = fromParam;
      } else if (userRole === "RIDER" || userRole === "MOTOTAXISTA") {
        targetUrl = "/repartidor";
      } else if (userRole === "MERCHANT_OWNER") {
        targetUrl = "/comercio";
      } else if (userRole === "CUSTOMER") {
        targetUrl = "/cuenta";
      }

      // Usar window.location.href para forzar el envío de cookies limpias
      window.location.href = targetUrl;
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {noticeMessage && (
        <div
          role="status"
          className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl flex items-center gap-2 font-semibold"
        >
          <Info className="w-4 h-4 shrink-0" />
          <span>{noticeMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="font-semibold text-[#52434E] dark:text-slate-300">
            Correo Electrónico o Teléfono
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-[#786673] absolute left-3 top-2.5" />
            <input
              type="text"
              required
              placeholder="tu-correo@tropigo.bo"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-[#FDFAF5] border border-[#E6D9C8] rounded-xl pl-9 pr-3 py-2 text-[#1E1620] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#573B59] font-medium dark:bg-white/[0.05] dark:border-white/10 dark:text-white dark:focus:bg-white/[0.08]"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="font-semibold text-[#52434E] dark:text-slate-300">Contraseña</label>
            <Link
              href="/forgot-password"
              className="text-[11px] font-semibold text-[#573B59] hover:underline dark:text-[#DEC4E0]"
            >
              ¿Olvidaste tu contraseña?
            </Link>
          </div>
          <div className="relative">
            <Lock className="w-4 h-4 text-[#786673] absolute left-3 top-2.5" />
            <input
              type="password"
              required
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-[#FDFAF5] border border-[#E6D9C8] rounded-xl pl-9 pr-3 py-2 text-[#1E1620] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#573B59] font-medium dark:bg-white/[0.05] dark:border-white/10 dark:text-white dark:focus:bg-white/[0.08]"
            />
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#402B42] hover:bg-[#573B59] text-white font-bold py-2.5 px-4 rounded-xl transition-colors flex items-center justify-center gap-2 shadow-sm shadow-[#402B42]/20 disabled:opacity-50"
          >
            <span>{loading ? "Comprobando credenciales..." : "Iniciar Sesión"}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>

      <div className="pt-3 border-t border-[#F4ECF5] dark:border-white/10 space-y-2.5 text-[11px] text-[#52434E] dark:text-slate-400">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1 font-medium">
            <ShieldCheck className="w-3.5 h-3.5 text-[#573B59] dark:text-[#DEC4E0]" />
            Acceso protegido por RBAC
          </span>
          <Link href="/" className="hover:text-[#402B42] font-semibold dark:hover:text-white">
            Ir a la Portada
          </Link>
        </div>
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/pedir"
            className="font-semibold text-[#573B59] hover:underline dark:text-[#DEC4E0]"
          >
            Volver al catálogo TropiGO
          </Link>
          <span className="text-[10px] text-[#786673] dark:text-slate-500">
            Clientes, comercios y riders
          </span>
        </div>
      </div>
    </div>
  );
}
