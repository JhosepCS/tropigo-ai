"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bike,
  CheckCircle2,
  Eye,
  EyeOff,
  Gift,
  KeyRound,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";

export interface AuthenticatedCustomerUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  verified: boolean;
  phoneVerified?: boolean;
  verifiedAt: string | null;
  verifiedChannel: string | null;
  authProvider: string | null;
  customer?: {
    id: string;
    loyaltyCode: string | null;
    loyaltyStamps: number;
    totalOrders: number;
    totalRides: number;
    defaultAddress: string | null;
    referencePoint: string | null;
    savedLatitude: number | null;
    savedLongitude: number | null;
  } | null;
}

export interface AuthChannelsInfo {
  whatsappConnected: boolean;
  emailEnabled: boolean;
  googleEnabled: boolean;
  facebookEnabled: boolean;
}

interface CustomerAuthGateProps {
  initialMode?: "LOGIN" | "REGISTER" | "VERIFY_ONLY";
  initialName?: string;
  initialPhone?: string;
  initialEmail?: string;
  channels: AuthChannelsInfo;
  notice?: string | null;
  onAuthenticated: (user: AuthenticatedCustomerUser) => void;
  onContinueGuest?: () => void;
  canClose?: boolean;
  onClose?: () => void;
}

const PENDING_AUTH_KEY = "tropigo.pending_auth";

export function CustomerAuthGate({
  initialMode = "LOGIN",
  initialName = "",
  initialPhone = "",
  initialEmail = "",
  channels,
  notice = null,
  onAuthenticated,
  onContinueGuest,
  canClose = false,
  onClose,
}: CustomerAuthGateProps) {
  const mode = initialMode;
  const [tab, setTab] = useState<"LOGIN" | "REGISTER">(
    initialMode === "LOGIN" ? "LOGIN" : "REGISTER"
  );
  const [step, setStep] = useState<"FORM" | "OTP">("FORM");

  // Formulario de Login (usuario existente)
  const [loginIdentifier, setLoginIdentifier] = useState(
    initialEmail || initialPhone || ""
  );
  const [loginPassword, setLoginPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Formulario de Registro + Verificación
  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState(initialPhone);
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [verifyChannel, setVerifyChannel] = useState<"WHATSAPP" | "EMAIL">(
    channels.whatsappConnected ? "WHATSAPP" : "EMAIL"
  );
  const [challengeToken, setChallengeToken] = useState("");
  const [maskedTarget, setMaskedTarget] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [canSavePendingFallback, setCanSavePendingFallback] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const handleOAuth = (provider: "google" | "facebook") => {
    setError(null);
    setInfoNotice(null);
    const enabled =
      provider === "google" ? channels.googleEnabled : channels.facebookEnabled;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();

    if (!enabled || !supabaseUrl) {
      setInfoNotice(
        `El acceso rápido con ${
          provider === "google" ? "Google" : "Facebook"
        } requiere habilitar el proveedor OAuth en Supabase. Ingresa ahora verificando tu WhatsApp o Correo electrónico.`
      );
      setTab("REGISTER");
      setStep("FORM");
      return;
    }

    const redirectTo = `${window.location.origin}/pedir`;
    window.location.href = `${supabaseUrl}/auth/v1/authorize?provider=${provider}&redirect_to=${encodeURIComponent(
      redirectTo
    )}`;
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoNotice(null);
    setLoading(true);
    try {
      const res = await fetch("/api/public/customer-auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: loginIdentifier.trim(),
          password,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.user) {
        setError(data?.error || "No se pudo iniciar sesión.");
        return;
      }
      onAuthenticated(data.user as AuthenticatedCustomerUser);
    } catch {
      setError("Error de conexión. Revisa tu internet e intenta nuevamente.");
    } finally {
      setLoading(false);
    }
  };

  const requestVerificationCode = async (overrideChannel?: "WHATSAPP" | "EMAIL") => {
    const chosenChannel = overrideChannel || verifyChannel;
    setError(null);
    setInfoNotice(null);
    setCanSavePendingFallback(false);
    setLoading(true);

    try {
      try {
        window.sessionStorage.setItem(
          PENDING_AUTH_KEY,
          JSON.stringify({ name: name.trim(), phone: phone.trim(), password })
        );
      } catch {
        // Sin almacenamiento de sesión no bloqueamos el flujo.
      }

      const res = await fetch("/api/public/customer-auth/send-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: mode === "VERIFY_ONLY" ? "VERIFY_EXISTING" : "REGISTER",
          channel: chosenChannel,
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          password,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data?.error || "No se pudo enviar el código de verificación.");
        return;
      }

      if (!data?.sent) {
        setError(
          data?.error ||
            "El canal seleccionado no pudo entregar el código en este momento."
        );
        if (data?.whatsappOffline || data?.emailFailed) {
          setCanSavePendingFallback(true);
        }
        return;
      }

      setVerifyChannel(chosenChannel);
      setChallengeToken(data.challengeToken || "");
      setMaskedTarget(
        data.maskedTarget || (chosenChannel === "EMAIL" ? email.trim() : phone.trim())
      );
      setOtpCode("");
      setResendCooldown(45);
      setStep("OTP");
      setInfoNotice(
        chosenChannel === "WHATSAPP"
          ? `Te enviamos un código de 6 dígitos a tu WhatsApp (${data.maskedTarget || phone}).`
          : `Te enviamos un correo a ${data.maskedTarget || email}. Toca 'Confirm email address' en Gmail y luego presiona el botón verde aquí.`
      );
    } catch {
      setError("Sin conexión con el servidor. Intenta nuevamente.");
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await requestVerificationCode();
  };

  const handleVerifyEmailLink = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/public/customer-auth/verify-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeToken,
          channel: "EMAIL",
          mode: "EMAIL_LINK_STATUS",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.user) {
        setError(data?.error || "Aún no detectamos la confirmación en tu correo.");
        return;
      }
      try {
        window.sessionStorage.removeItem(PENDING_AUTH_KEY);
      } catch {}
      onAuthenticated(data.user as AuthenticatedCustomerUser);
    } catch {
      setError("Error de conexión al comprobar tu verificación.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = otpCode.replace(/\D/g, "");
    if (cleaned.length !== 6) {
      setError("Ingresa los 6 dígitos del código de verificación.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/public/customer-auth/verify-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeToken,
          code: cleaned,
          channel: verifyChannel,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.user) {
        setError(data?.error || "Código inválido o expirado.");
        return;
      }
      try {
        window.sessionStorage.removeItem(PENDING_AUTH_KEY);
      } catch {}
      onAuthenticated(data.user as AuthenticatedCustomerUser);
    } catch {
      setError("Error de conexión al verificar el código.");
    } finally {
      setLoading(false);
    }
  };

  const handleSavePendingAccount = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/public/customer-auth/register-pending", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          password,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.user) {
        setError(data?.error || "No se pudo guardar la cuenta.");
        return;
      }
      onAuthenticated(data.user as AuthenticatedCustomerUser);
    } catch {
      setError("Error de conexión. Intenta nuevamente.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF7F2] font-sans text-[#2A1B2C]">
      {/* Hero superior de bienvenida TropiGO */}
      <div className="relative overflow-hidden bg-[#402B42] px-5 pb-12 pt-[max(1.5rem,env(safe-area-inset-top))] text-white">
        <div className="relative mx-auto flex max-w-md flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[24%] bg-[#004D2E]">
                <img
                  src="/images/tropigo-logo.png"
                  alt="TropiGO"
                  className="h-full w-full object-cover"
                />
              </div>
              <div>
                <p className="font-display text-2xl font-extrabold italic leading-none tracking-tight">
                  <span className="text-white">Tropi</span>
                  <span className="text-[#F5C22B]">GO</span>
                </p>
                <p className="mt-1 text-[11px] font-semibold text-white/75">
                  Ivirgarzama · Trópico de Cochabamba
                </p>
              </div>
            </div>

            {canClose && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/25"
              >
                Volver
              </button>
            )}
          </div>

          <div className="space-y-1.5 pt-1">
            <h1 className="font-display text-2xl font-extrabold leading-tight tracking-tight sm:text-[26px]">
              {initialMode === "VERIFY_ONLY"
                ? "Verifica tu cuenta TropiGO"
                : "Tu delivery tropical, rápido y verificado"}
            </h1>
            <p className="text-xs leading-relaxed text-white/80">
              Inicia sesión o verifica tu número para pedir comida, hacer compras en
              el súper, solicitar mototaxi y acumular sellos en tu ruleta de premios.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 pt-0.5 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[#F5C22B]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Cuenta verificada
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-white/90">
              <Bike className="h-3.5 w-3.5 text-[#9BC53D]" />
              Envíos desde 10 Bs.
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-white/90">
              <Gift className="h-3.5 w-3.5 text-[#F5C22B]" />
              Ruleta de premios
            </span>
          </div>
        </div>
      </div>

      {/* Tarjeta principal de Login / Registro y Verificación */}
      <div className="relative z-10 mx-auto -mt-7 w-full max-w-md flex-1 px-4 pb-10">
        <div className="rounded-2xl border border-[#EDE4D7] bg-white p-5 sm:p-6">
          {notice && !error && (
            <div
              role="status"
              className="mb-4 flex items-start gap-2 rounded-xl border border-[#D8C9DC] bg-[#F2E9F3] p-3 text-[12px] font-semibold text-[#402B42]"
            >
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{notice}</span>
            </div>
          )}

          {/* Selector tipo pestañas: Ingresar vs Registrarme y Verificar */}
          {step === "FORM" && (
            <div className="mb-5 grid grid-cols-2 rounded-xl bg-[#FAF7F2] p-1 border border-[#EDE4D7]">
              <button
                type="button"
                onClick={() => {
                  setTab("LOGIN");
                  setError(null);
                  setInfoNotice(null);
                }}
                aria-pressed={tab === "LOGIN"}
                className={`min-h-11 rounded-lg py-2.5 text-[13px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2 ${
                  tab === "LOGIN"
                    ? "bg-[#402B42] text-white"
                    : "text-[#7A6A75] hover:text-[#2A1B2C]"
                }`}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("REGISTER");
                  setError(null);
                  setInfoNotice(null);
                }}
                aria-pressed={tab === "REGISTER"}
                className={`min-h-11 rounded-lg py-2.5 text-[13px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2 ${
                  tab === "REGISTER"
                    ? "bg-[#004D2E] text-white"
                    : "text-[#7A6A75] hover:text-[#2A1B2C]"
                }`}
              >
                {initialMode === "VERIFY_ONLY" ? "Verificar cuenta" : "Registrarme y verificar"}
              </button>
            </div>
          )}

          {initialMode === "VERIFY_ONLY" && step === "FORM" && (
            <p className="mb-4 rounded-xl bg-[#FAF7F2] px-3 py-2 text-[11.5px] leading-relaxed text-[#52434E]">
              Estás verificando tu cuenta actual. Si tu cuenta ya estaba verificada,
              cambia a <strong>Iniciar sesión</strong> e ingresa con tu contraseña.
            </p>
          )}

          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-xl border border-[#F3C9BF] bg-[#FDF0EC] p-3 text-[12px] font-semibold text-[#A22A1A]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {infoNotice && (
            <div
              role="status"
              className="mb-4 flex items-start gap-2 rounded-xl border border-[#CBE3D4] bg-[#EAF3EC] p-3 text-[12px] font-semibold text-[#004D2E]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{infoNotice}</span>
            </div>
          )}

          {step === "OTP" ? (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStep("FORM");
                    setError(null);
                  }}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FAF7F2] text-[#2A1B2C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2"
                  aria-label="Volver al formulario"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <div>
                  <h2 className="text-[15px] font-bold text-[#2A1B2C]">
                    Confirmar código de verificación
                  </h2>
                  <p className="text-[11px] text-[#7A6A75]">
                    Enviado a {maskedTarget}
                  </p>
                </div>
              </div>

              {verifyChannel === "EMAIL" && (
                <div className="space-y-3 rounded-2xl border border-[#EDE4D7] bg-[#FAF7F2] p-3.5 text-xs">
                  <p className="font-bold text-[#2A1B2C]">
                    Pasos para verificar desde tu correo:
                  </p>
                  <ol className="list-decimal space-y-1 pl-4 text-[11px] leading-relaxed text-[#7A6A75]">
                    <li>Abre el correo de Supabase Auth en tu bandeja y toca <strong>Confirm email address</strong> (o <strong>Log In</strong>).</li>
                    <li>Si tu navegador intenta abrir <code>localhost:3000</code> y no carga, solo vuelve a esta pestaña o app.</li>
                    <li>Presiona el botón verde de abajo para validar al instante.</li>
                  </ol>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleVerifyEmailLink()}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#004D2E] text-sm font-bold text-white transition-colors hover:bg-[#003B23] disabled:opacity-60"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    {loading ? "Comprobando correo..." : "Ya toqué el enlace · Verificar ahora"}
                  </button>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#2A1B2C]">
                  {verifyChannel === "EMAIL"
                    ? "O ingresa código de 6 dígitos (si tu correo lo muestra)"
                    : "Código de 6 dígitos"}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required={verifyChannel === "WHATSAPP"}
                  value={otpCode}
                  onChange={(e) =>
                    setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="123456"
                  className="h-14 w-full rounded-2xl border-2 border-[#EDE4D7] bg-[#FAF7F2] text-center font-mono text-2xl font-bold tracking-[0.45em] text-[#2A1B2C] outline-none focus:border-[#004D2E] focus:bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={loading || otpCode.length !== 6}
                className={`flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold transition-colors disabled:opacity-60 ${
                  verifyChannel === "EMAIL"
                    ? "border border-[#004D2E] bg-white text-[#004D2E] hover:bg-[#EAF3EC]"
                    : "bg-[#004D2E] text-white hover:bg-[#003B23]"
                }`}
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                {loading
                  ? "Verificando..."
                  : verifyChannel === "EMAIL"
                  ? "Verificar con código de 6 dígitos"
                  : "Verificar y entrar a TropiGO"}
              </button>

              <div className="flex items-center justify-between pt-1 text-[11px] font-bold">
                <button
                  type="button"
                  disabled={loading || resendCooldown > 0}
                  onClick={() => void requestVerificationCode(verifyChannel)}
                  className="text-[#004D2E] disabled:text-[#9A8C95]"
                >
                  {resendCooldown > 0
                    ? `Reenviar en ${resendCooldown}s`
                    : "Reenviar código"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const alt = verifyChannel === "WHATSAPP" ? "EMAIL" : "WHATSAPP";
                    setStep("FORM");
                    setVerifyChannel(alt);
                  }}
                  className="text-[#402B42] underline"
                >
                  {verifyChannel === "WHATSAPP"
                    ? "Probar con Correo"
                    : "Probar con WhatsApp"}
                </button>
              </div>
            </form>
          ) : tab === "LOGIN" ? (
            <div className="space-y-4">
              <form onSubmit={handleLoginSubmit} className="space-y-3.5">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#2A1B2C]">
                    Celular WhatsApp o Correo electrónico
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A6A75]" />
                    <input
                      type="text"
                      required
                      value={loginIdentifier}
                      onChange={(e) => setLoginIdentifier(e.target.value)}
                      placeholder="Ej: 71234567 o tu@correo.com"
                      className="h-12 w-full rounded-2xl border border-[#EDE4D7] bg-[#FAF7F2] pl-10 pr-3 text-sm text-[#2A1B2C] outline-none focus:border-[#402B42] focus:bg-white"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#2A1B2C]">
                    Contraseña
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A6A75]" />
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Tu contraseña"
                      className="h-12 w-full rounded-2xl border border-[#EDE4D7] bg-[#FAF7F2] pl-10 pr-10 text-sm text-[#2A1B2C] outline-none focus:border-[#402B42] focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7A6A75]"
                      aria-label="Mostrar u ocultar contraseña"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="text-right">
                  <Link
                    href="/forgot-password"
                    className="inline-flex min-h-8 items-center text-[11.5px] font-bold text-[#004D2E] underline decoration-[#004D2E]/40 underline-offset-2"
                  >
                    ¿Olvidaste tu contraseña? Recuperar por WhatsApp
                  </Link>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#402B42] text-sm font-bold text-white transition-colors hover:bg-[#2A1B2C] disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowRight className="h-4 w-4" />
                  )}
                  {loading ? "Ingresando..." : "Ingresar a mi cuenta"}
                </button>
              </form>

              <div className="relative flex items-center py-1">
                <div className="flex-1 border-t border-[#EDE4D7]" />
                <span className="px-3 text-[11px] font-bold uppercase tracking-wider text-[#9A8C95]">
                  O ingresa / verifícate con
                </span>
                <div className="flex-1 border-t border-[#EDE4D7]" />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setTab("REGISTER");
                    setVerifyChannel("WHATSAPP");
                  }}
                  className="flex h-11 items-center justify-center gap-2 rounded-2xl border border-[#EDE4D7] bg-[#EAF3EC] text-xs font-bold text-[#004D2E]"
                >
                  <MessageCircle className="h-4 w-4" />
                  WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab("REGISTER");
                    setVerifyChannel("EMAIL");
                  }}
                  className="flex h-11 items-center justify-center gap-2 rounded-2xl border border-[#EDE4D7] bg-white text-xs font-bold text-[#2A1B2C]"
                >
                  <Mail className="h-4 w-4 text-[#C84B09]" />
                  E-mail
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleOAuth("google")}
                  className="flex h-11 items-center justify-center gap-2 rounded-2xl border border-[#EDE4D7] bg-white text-xs font-bold text-[#2A1B2C] hover:bg-[#FAF7F2]"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M23.52 12.27c0-.85-.08-1.68-.22-2.47H12v4.67h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.59-5.15 3.59-8.82z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.11A12 12 0 0 0 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.27 14.28a7.21 7.21 0 0 1 0-4.56V6.61H1.27a12 12 0 0 0 0 10.78l4-3.11z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.61l4 3.11c.95-2.85 3.6-4.97 6.73-4.97z"
                    />
                  </svg>
                  Google
                </button>
                <button
                  type="button"
                  onClick={() => handleOAuth("facebook")}
                  className="flex h-11 items-center justify-center gap-2 rounded-2xl bg-[#1877F2] text-xs font-bold text-white hover:bg-[#166FE5]"
                >
                  <span className="text-sm font-bold">f</span>
                  Facebook
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-bold text-[#2A1B2C]">
                  Tu nombre completo
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej: Carlos Mendoza"
                  className="h-11 w-full rounded-2xl border border-[#EDE4D7] bg-[#FAF7F2] px-3.5 text-sm text-[#2A1B2C] outline-none focus:border-[#004D2E] focus:bg-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#2A1B2C]">
                  Número de celular / WhatsApp
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A6A75]" />
                  <input
                    type="tel"
                    inputMode="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Ej: 71234567"
                    className="h-11 w-full rounded-2xl border border-[#EDE4D7] bg-[#FAF7F2] pl-10 pr-3.5 text-sm text-[#2A1B2C] outline-none focus:border-[#004D2E] focus:bg-white"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#2A1B2C]">
                  Correo electrónico {verifyChannel === "EMAIL" ? "*" : "(opcional)"}
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A6A75]" />
                  <input
                    type="email"
                    required={verifyChannel === "EMAIL"}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tu@correo.com"
                    className="h-11 w-full rounded-2xl border border-[#EDE4D7] bg-[#FAF7F2] pl-10 pr-3.5 text-sm text-[#2A1B2C] outline-none focus:border-[#004D2E] focus:bg-white"
                  />
                </div>
              </div>

              {mode !== "VERIFY_ONLY" && (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#2A1B2C]">
                    Crea tu contraseña (mín. 6 caracteres)
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A6A75]" />
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="h-11 w-full rounded-2xl border border-[#EDE4D7] bg-[#FAF7F2] pl-10 pr-10 text-sm text-[#2A1B2C] outline-none focus:border-[#004D2E] focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7A6A75]"
                      aria-label="Mostrar u ocultar contraseña"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* Canal de verificación */}
              <div className="space-y-1.5 pt-1">
                <p className="text-[11px] font-bold text-[#2A1B2C]">
                  ¿Dónde enviamos tu código de verificación?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setVerifyChannel("WHATSAPP")}
                    className={`rounded-2xl border p-2.5 text-left transition-all ${
                      verifyChannel === "WHATSAPP"
                        ? "border-[#004D2E] bg-[#EAF3EC]"
                        : "border-[#EDE4D7] bg-[#FAF7F2]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <MessageCircle className="h-4 w-4 text-[#004D2E]" />
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                          channels.whatsappConnected
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {channels.whatsappConnected ? "En línea" : "QR pend."}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-bold text-[#2A1B2C]">WhatsApp</p>
                    <p className="text-[11px] text-[#7A6A75]">Código de 6 dígitos</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setVerifyChannel("EMAIL")}
                    className={`rounded-2xl border p-2.5 text-left transition-all ${
                      verifyChannel === "EMAIL"
                        ? "border-[#004D2E] bg-[#EAF3EC]"
                        : "border-[#EDE4D7] bg-[#FAF7F2]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <Mail className="h-4 w-4 text-[#C84B09]" />
                      <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[11px] font-bold text-emerald-800">
                        {channels.emailEnabled ? "Activo" : "Correo"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-bold text-[#2A1B2C]">Correo E-mail</p>
                    <p className="text-[11px] text-[#7A6A75]">Código o enlace</p>
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#004D2E] text-sm font-bold text-white transition-colors hover:bg-[#003B23] disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4 text-[#F5C22B]" />
                )}
                {loading ? "Enviando código..." : "Enviar código de verificación"}
              </button>

              {canSavePendingFallback && mode !== "VERIFY_ONLY" && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleSavePendingAccount()}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-[#402B42]/25 bg-[#F2E9F3] text-xs font-bold text-[#402B42]"
                >
                  Guardar cuenta y verificar más tarde
                </button>
              )}
            </form>
          )}
        </div>

        {onContinueGuest && (
          <button
            type="button"
            onClick={onContinueGuest}
            className="mt-4 min-h-11 w-full py-2 text-center text-xs font-bold text-[#402B42] underline decoration-[#402B42]/30 underline-offset-2 hover:text-[#2A1B2C]"
          >
            Seguir explorando el catálogo como invitado
          </button>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11.5px] font-bold text-[#52434E]">
          <Link href="/" className="inline-flex min-h-9 items-center hover:text-[#2A1B2C]">
            Inicio TropiGO
          </Link>
          <Link href="/cuenta" className="inline-flex min-h-9 items-center hover:text-[#2A1B2C]">
            Mi cuenta
          </Link>
          <Link
            href="/forgot-password"
            className="inline-flex min-h-9 items-center hover:text-[#2A1B2C]"
          >
            Recuperar contraseña
          </Link>
        </div>
      </div>
    </div>
  );
}
