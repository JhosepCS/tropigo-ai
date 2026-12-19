"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/ui/logo";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  User,
  KeyRound,
  Laptop,
  LogOut,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  Store,
  Bike,
  LayoutDashboard,
  ShieldAlert,
} from "lucide-react";

type CuentaUser = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  createdAt: string | Date;
  profile?: { documentNumber?: string | null } | null;
};

type CuentaSession = {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string | Date;
};

type ApiErrorBody = { error?: string; message?: string };

function readMessage(payload: unknown, fallback: string): string {
  if (payload && typeof payload === "object") {
    const body = payload as ApiErrorBody;
    if (typeof body.error === "string" && body.error.trim()) return body.error;
    if (typeof body.message === "string" && body.message.trim()) return body.message;
  }
  return fallback;
}

export function CuentaClient({
  initialUser,
  initialSessions,
}: {
  initialUser: CuentaUser;
  initialSessions: CuentaSession[];
}) {
  const router = useRouter();
  const [user, setUser] = useState(initialUser);
  const [sessions, setSessions] = useState(initialSessions);

  // Sesión vencida o revocada mientras la página estaba abierta.
  const [sessionExpired, setSessionExpired] = useState(false);

  // Formulario Perfil
  const [name, setName] = useState(user.name || "");
  const [phone, setPhone] = useState(user.phone || "");
  const [documentNumber, setDocumentNumber] = useState(
    user.profile?.documentNumber || ""
  );
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Formulario Contraseña
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Confirmación en línea para cerrar una sesión remota.
  const [confirmingSessionId, setConfirmingSessionId] = useState<string | null>(
    null
  );
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(
    null
  );
  const [sessionsError, setSessionsError] = useState<string | null>(null);

  const handleExpired = () => {
    setSessionExpired(true);
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsUpdatingProfile(true);
    setProfileMessage(null);
    setProfileError(null);

    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone, documentNumber }),
      });

      const data: unknown = await res.json().catch(() => null);

      if (res.status === 401) {
        handleExpired();
        return;
      }

      if (!res.ok) {
        setProfileError(readMessage(data, "Error al actualizar el perfil."));
        return;
      }

      const updated = (data as { user?: Partial<CuentaUser> } | null)?.user;
      if (updated) {
        setUser((prev) => ({ ...prev, ...updated }));
      }
      setProfileMessage("Tus datos personales fueron actualizados con éxito.");
    } catch {
      setProfileError(
        "No pudimos conectar con el servidor. Revisa tu internet e intenta otra vez."
      );
    } finally {
      setIsUpdatingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordMessage(null);

    if (newPassword.length < 8) {
      setPasswordError("La nueva contraseña debe tener al menos 8 caracteres.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("Las contraseñas no coinciden.");
      return;
    }

    setIsChangingPassword(true);

    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      const data: unknown = await res.json().catch(() => null);

      if (res.status === 401) {
        handleExpired();
        return;
      }

      if (!res.ok) {
        setPasswordError(readMessage(data, "Error al cambiar la contraseña."));
        return;
      }

      setPasswordMessage(
        readMessage(
          data,
          "Contraseña actualizada. Las demás sesiones fueron cerradas por seguridad."
        )
      );
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSessions((prev) => prev.slice(0, 1));
    } catch {
      setPasswordError(
        "No pudimos conectar con el servidor. Revisa tu internet e intenta otra vez."
      );
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setSessionsError(null);
    setRevokingSessionId(sessionId);

    try {
      const res = await fetch("/api/auth/revoke-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });

      if (res.status === 401) {
        handleExpired();
        return;
      }

      if (!res.ok) {
        const data: unknown = await res.json().catch(() => null);
        setSessionsError(
          readMessage(data, "No se pudo cerrar la sesión remota.")
        );
        return;
      }

      setSessions((prev) => prev.filter((session) => session.id !== sessionId));
      setConfirmingSessionId(null);
    } catch {
      setSessionsError(
        "No pudimos conectar con el servidor. Revisa tu internet e intenta otra vez."
      );
    } finally {
      setRevokingSessionId(null);
    }
  };

  const getBackLink = () => {
    if (["SUPERADMIN", "ADMIN", "OPERATOR"].includes(user.role)) {
      return {
        href: "/dashboard",
        label: "Volver a Administración KDS",
        icon: LayoutDashboard,
      };
    }
    if (user.role === "MERCHANT_OWNER") {
      return { href: "/comercio", label: "Volver a Mi Cocina", icon: Store };
    }
    if (["RIDER", "MOTOTAXISTA"].includes(user.role)) {
      return { href: "/repartidor", label: "Volver a Mis Entregas", icon: Bike };
    }
    return { href: "/", label: "Volver al Catálogo", icon: ArrowLeft };
  };

  const backLink = getBackLink();
  const BackIcon = backLink.icon;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16">
      {/* Top Navbar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-2xs">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Logo size="sm" href="/" />
            <div className="h-5 w-px bg-slate-200" />
            <span className="text-xs font-black text-slate-900">
              Gestión de Cuenta & Perfil
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href={backLink.href}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-emerald-700 px-3 py-1.5 rounded-xl hover:bg-slate-100 transition-colors"
            >
              <BackIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{backLink.label}</span>
            </Link>

            <Link
              href="/api/auth/logout"
              className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 hover:bg-rose-50 px-3 py-1.5 rounded-xl transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Cerrar Sesión</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Contenido Principal */}
      <main className="max-w-4xl mx-auto p-4 sm:p-6 space-y-6">
        {sessionExpired && (
          <div
            role="alert"
            className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 flex flex-col sm:flex-row sm:items-center gap-3 justify-between"
          >
            <div className="flex items-start gap-2">
              <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-black">Tu sesión venció</p>
                <p className="text-xs mt-0.5">
                  Por seguridad no guardamos cambios sin sesión activa. Vuelve a
                  ingresar y continúa desde donde estabas.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                router.push("/login?from=%2Fcuenta&notice=expired")
              }
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-amber-600 px-4 text-xs font-bold text-white hover:bg-amber-700 transition-colors"
            >
              Iniciar sesión
            </button>
          </div>
        )}

        {/* Tarjeta de Identificación del Usuario */}
        <div className="p-6 rounded-3xl bg-gradient-to-r from-emerald-800 to-teal-900 text-white shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-white/10 text-emerald-300 flex items-center justify-center font-black text-xl border border-white/20">
              {user.name?.charAt(0).toUpperCase() || "U"}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-black">{user.name}</h1>
                <span className="text-[10px] font-black uppercase bg-emerald-400 text-emerald-950 px-2 py-0.5 rounded-full">
                  {user.role}
                </span>
              </div>
              <p className="text-xs text-emerald-100 mt-0.5">{user.email}</p>
              {user.phone && (
                <p className="text-[11px] text-emerald-200 mt-0.5">
                  WhatsApp: {user.phone}
                </p>
              )}
              <p className="text-[11px] text-emerald-200 mt-0.5">
                Estado:{" "}
                <span className="font-bold text-emerald-300">Activo</span> •
                Trópico de Cochabamba
              </p>
            </div>
          </div>

          <div className="text-left sm:text-right text-xs text-emerald-100">
            <span className="block font-semibold">Miembro desde:</span>
            <span className="font-mono text-[11px]">
              {new Date(user.createdAt).toLocaleDateString("es-BO", {
                year: "numeric",
                month: "short",
                day: "numeric",
              })}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Formulario 1: Datos Personales */}
          <Card>
            <CardHeader className="pb-3 border-b border-slate-100">
              <CardTitle className="text-sm font-black text-slate-900 flex items-center gap-2">
                <User className="w-4 h-4 text-emerald-600" />
                <span>Datos Personales</span>
              </CardTitle>
            </CardHeader>

            <CardContent className="p-4 space-y-4 text-xs">
              {profileMessage && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{profileMessage}</span>
                </div>
              )}

              {profileError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{profileError}</span>
                </div>
              )}

              <form onSubmit={handleUpdateProfile} className="space-y-3">
                <div className="space-y-1">
                  <label
                    htmlFor="cuenta-name"
                    className="font-semibold text-slate-700"
                  >
                    Nombre Completo
                  </label>
                  <input
                    id="cuenta-name"
                    type="text"
                    autoComplete="name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="cuenta-phone"
                    className="font-semibold text-slate-700"
                  >
                    Teléfono (WhatsApp)
                  </label>
                  <input
                    id="cuenta-phone"
                    type="tel"
                    autoComplete="tel"
                    inputMode="tel"
                    placeholder="+591XXXXXXXX"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <p className="text-[11px] text-slate-500">
                    Este número recibe tus avisos y el enlace de recuperación de
                    contraseña.
                  </p>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="cuenta-document"
                    className="font-semibold text-slate-700"
                  >
                    Cédula de Identidad (CI)
                  </label>
                  <input
                    id="cuenta-document"
                    type="text"
                    placeholder="Ej: 7891234-CBBA"
                    value={documentNumber}
                    onChange={(e) => setDocumentNumber(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="pt-2">
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    isLoading={isUpdatingProfile}
                    className="w-full"
                  >
                    Guardar Cambios de Perfil
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Formulario 2: Seguridad y Cambio de Contraseña */}
          <Card>
            <CardHeader className="pb-3 border-b border-slate-100">
              <CardTitle className="text-sm font-black text-slate-900 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-emerald-600" />
                <span>Seguridad & Contraseña</span>
              </CardTitle>
            </CardHeader>

            <CardContent className="p-4 space-y-4 text-xs">
              {passwordMessage && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{passwordMessage}</span>
                </div>
              )}

              {passwordError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{passwordError}</span>
                </div>
              )}

              <form onSubmit={handleChangePassword} className="space-y-3">
                <div className="space-y-1">
                  <label
                    htmlFor="cuenta-current-password"
                    className="font-semibold text-slate-700"
                  >
                    Contraseña Actual
                  </label>
                  <input
                    id="cuenta-current-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="cuenta-new-password"
                    className="font-semibold text-slate-700"
                  >
                    Nueva Contraseña
                  </label>
                  <input
                    id="cuenta-new-password"
                    type="password"
                    autoComplete="new-password"
                    required
                    placeholder="Mínimo 8 caracteres"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="cuenta-confirm-password"
                    className="font-semibold text-slate-700"
                  >
                    Confirmar Nueva Contraseña
                  </label>
                  <input
                    id="cuenta-confirm-password"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="pt-2">
                  <Button
                    type="submit"
                    variant="outline"
                    size="sm"
                    isLoading={isChangingPassword}
                    className="w-full"
                  >
                    Actualizar Contraseña
                  </Button>
                </div>
              </form>

              <p className="border-t border-slate-100 pt-3 text-[11px] leading-relaxed text-slate-500">
                ¿No recuerdas tu contraseña actual?{" "}
                <Link
                  href="/forgot-password"
                  className="font-bold text-emerald-700 hover:underline"
                >
                  Recuperar por WhatsApp
                </Link>
                .
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Sección 3: Sesiones Activas & Dispositivos */}
        <Card>
          <CardHeader className="pb-3 border-b border-slate-100 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Laptop className="w-4 h-4 text-emerald-600" />
              <span>Sesiones Activas & Dispositivos Conectados</span>
            </CardTitle>
            <span className="text-[11px] font-bold text-slate-500">
              {sessions.length} sesión(es) registrada(s)
            </span>
          </CardHeader>

          <CardContent className="p-4 space-y-3 text-xs">
            {sessionsError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{sessionsError}</span>
              </div>
            )}

            {sessions.length === 0 ? (
              <p className="text-slate-400 py-3 text-center">
                No hay otras sesiones activas registradas en la base de datos.
              </p>
            ) : (
              <div className="space-y-2">
                {sessions.map((sess) => (
                  <div
                    key={sess.id}
                    className="flex flex-col gap-2 p-3 rounded-2xl bg-slate-50 border border-slate-200/80 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600">
                        <Laptop className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-bold text-slate-900 truncate max-w-xs sm:max-w-md">
                          {sess.userAgent || "Navegador Web"}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          IP: {sess.ipAddress || "127.0.0.1"} • Iniciada el{" "}
                          {new Date(sess.createdAt).toLocaleDateString("es-BO", {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    </div>

                    {confirmingSessionId === sess.id ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleRevokeSession(sess.id)}
                          disabled={revokingSessionId === sess.id}
                          className="min-h-9 rounded-lg bg-rose-600 px-2.5 text-xs font-bold text-white transition-colors hover:bg-rose-700 disabled:opacity-60"
                        >
                          {revokingSessionId === sess.id
                            ? "Cerrando…"
                            : "Confirmar cierre"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmingSessionId(null)}
                          disabled={revokingSessionId === sess.id}
                          className="min-h-9 rounded-lg px-2.5 text-xs font-bold text-slate-600 transition-colors hover:bg-slate-200 disabled:opacity-60"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSessionsError(null);
                          setConfirmingSessionId(sess.id);
                        }}
                        className="self-start text-xs font-bold text-rose-600 hover:text-rose-800 hover:bg-rose-50 px-2.5 py-1 rounded-lg transition-colors sm:self-auto"
                      >
                        Cerrar
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <p className="border-t border-slate-100 pt-3 text-[11px] text-slate-500">
              Si ves un dispositivo que no reconoces, ciérralo y{" "}
              <Link
                href="/forgot-password"
                className="font-bold text-emerald-700 hover:underline"
              >
                cambia tu contraseña
              </Link>
              .
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
