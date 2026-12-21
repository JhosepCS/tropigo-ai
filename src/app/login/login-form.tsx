"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Info,
  Lock,
  Phone,
  ShieldCheck,
} from "lucide-react";

const STAFF_AREA_PREFIXES = ["/dashboard", "/comercio", "/repartidor", "/crm"];

/**
 * Solo rutas internas de la app de clientes: evita redirecciones abiertas con
 * `?from=` y nunca manda a un cliente al panel de operaciones.
 */
function sanitizeFrom(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  if (trimmed.includes("\\") || /[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  if (trimmed.startsWith("/api/")) return null;
  const pathOnly = trimmed.split(/[?#]/)[0];
  if (STAFF_AREA_PREFIXES.some((prefix) => pathOnly === prefix || pathOnly.startsWith(`${prefix}/`))) {
    return null;
  }
  return trimmed;
}

export function LoginForm() {
  const searchParams = useSearchParams();
  const fromParam = sanitizeFrom(searchParams.get("from"));
  const noticeParam = searchParams.get("notice");
  const noticeMessage =
    noticeParam === "logged_out"
      ? "Cerraste sesión correctamente."
      : noticeParam === "expired"
      ? "Tu sesión venció. Inicia sesión nuevamente para continuar."
      : noticeParam === "password_reset"
      ? "Tu contraseña se actualizó correctamente. Ya puedes iniciar sesión."
      : null;

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(
    searchParams.get("error") === "unauthorized"
      ? "Inicia sesión con tu cuenta de cliente para continuar."
      : null
  );
  const [isStaffAccount, setIsStaffAccount] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [loading, setLoading] = useState(false);

  // El botón de Google aparece automáticamente cuando el proveedor OAuth está
  // habilitado en Supabase Auth; no bloquea la carga del formulario.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/public/customer-auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.channels?.googleEnabled) {
          setGoogleEnabled(true);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const handleGoogleLogin = () => {
    setError(null);
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    if (!supabaseUrl) {
      setError(
        "El acceso con Google aún no está disponible. Ingresa con tu celular o correo."
      );
      return;
    }
    const redirectTo = `${window.location.origin}/pedir`;
    window.location.href = `${supabaseUrl}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(
      redirectTo
    )}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/public/customer-auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.user) {
        setIsStaffAccount(data?.code === "STAFF_ACCOUNT");
        throw new Error(data?.error || "No pudimos iniciar sesión. Revisa tus datos.");
      }

      if (data.token) {
        try {
          localStorage.setItem("tropigo_token", data.token);
        } catch {}
      }

      window.location.href = fromParam || "/cuenta";
    } catch (err: any) {
      setError(err?.message || "No pudimos iniciar sesión. Revisa tus datos.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 text-sm">
      {noticeMessage && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-800"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{noticeMessage}</span>
        </div>
      )}

      {googleEnabled && (
        <>
          <button
            type="button"
            onClick={handleGoogleLogin}
            className="flex min-h-12 w-full items-center justify-center gap-2.5 rounded-2xl border border-[#EDE4D7] bg-white px-4 text-sm font-bold text-[#2A1B2C] transition-colors hover:bg-[#FAF7F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#54801A]"
          >
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
              <path
                fill="#FFC107"
                d="M43.611 20.083H42V20H24v8h11.303C33.654 32.657 29.223 36 24 36c-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"
              />
              <path
                fill="#FF3D00"
                d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"
              />
              <path
                fill="#4CAF50"
                d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0124 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"
              />
              <path
                fill="#1976D2"
                d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 01-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"
              />
            </svg>
            <span>Continuar con Google</span>
          </button>
          <div className="flex items-center gap-3 text-[11px] font-semibold text-[#7A6A75]">
            <span className="h-px flex-1 bg-[#EDE4D7]" aria-hidden="true" />
            <span>o con tu celular o correo</span>
            <span className="h-px flex-1 bg-[#EDE4D7]" aria-hidden="true" />
          </div>
        </>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <span>{error}</span>
              {isStaffAccount && (
                <Link
                  href="/crm/login"
                  className="block font-bold underline underline-offset-2"
                >
                  Ir al acceso del CRM
                </Link>
              )}
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="customerLoginIdentifier" className="text-xs font-bold text-[#2A1B2C]">
            Celular o correo electrónico
          </label>
          <div className="relative">
            <Phone
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A6A75]"
              aria-hidden="true"
            />
            <input
              id="customerLoginIdentifier"
              name="identifier"
              type="text"
              required
              autoComplete="username"
              placeholder="Ej: 71234567 o tu@correo.com"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="h-12 w-full rounded-2xl border border-[#EDE4D7] bg-[#FAF7F2] pl-10 pr-3.5 text-sm font-medium text-[#2A1B2C] outline-none transition-colors focus:border-[#004D2E] focus:bg-white focus-visible:ring-2 focus-visible:ring-[#54801A]"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="customerLoginPassword" className="text-xs font-bold text-[#2A1B2C]">
              Contraseña
            </label>
            <Link
              href="/forgot-password"
              className="inline-flex min-h-9 items-center text-xs font-bold text-[#004D2E] underline decoration-[#004D2E]/30 underline-offset-2 hover:text-[#003B23]"
            >
              ¿Olvidaste tu contraseña?
            </Link>
          </div>
          <div className="relative">
            <Lock
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A6A75]"
              aria-hidden="true"
            />
            <input
              id="customerLoginPassword"
              name="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              placeholder="Tu contraseña"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-12 w-full rounded-2xl border border-[#EDE4D7] bg-[#FAF7F2] pl-10 pr-12 text-sm font-medium text-[#2A1B2C] outline-none transition-colors focus:border-[#004D2E] focus:bg-white focus-visible:ring-2 focus-visible:ring-[#54801A]"
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
              aria-pressed={showPassword}
              className="absolute right-1 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-[#7A6A75] transition-colors hover:bg-[#F2E9DF] hover:text-[#2A1B2C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#54801A]"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#004D2E] px-4 text-sm font-bold text-white transition-colors hover:bg-[#003B23] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#54801A] focus-visible:ring-offset-2 disabled:opacity-60"
        >
          <span>{loading ? "Ingresando..." : "Iniciar sesión"}</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>

      <div className="rounded-2xl border border-[#EDE4D7] bg-[#FAF7F2] p-3.5 text-xs leading-relaxed text-[#5A3E4F]">
        <p className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#004D2E]" aria-hidden="true" />
          <span>
            Entra para ver tus pedidos, tu tarjeta de sellos y tus direcciones.
            ¿Aún no tienes cuenta?{" "}
            <Link
              href="/pedir?auth=register"
              className="font-bold text-[#004D2E] underline decoration-[#004D2E]/30 underline-offset-2 hover:text-[#003B23]"
            >
              Créala aquí con tu celular o correo
            </Link>
            .
          </span>
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-[#EDE4D7] pt-3 text-[11px] font-semibold text-[#5A3E4F]">
        <Link
          href="/pedir"
          className="inline-flex min-h-11 items-center gap-1.5 hover:text-[#004D2E]"
        >
          Explorar catálogo
        </Link>
        <Link
          href="/crm/login"
          className="inline-flex min-h-11 items-center gap-1.5 hover:text-[#004D2E]"
        >
          Acceso CRM (comercios, riders y equipo)
        </Link>
      </div>
    </div>
  );
}
