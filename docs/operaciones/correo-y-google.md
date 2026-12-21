# Correo (Brevo) y acceso con Google

Guía para activar la verificación por correo y el botón **Continuar con Google**
de la app de clientes. Todo se configura en paneles externos (Brevo, Supabase y
Google Cloud); **ningún secreto va en el repositorio ni en la bóveda**.

> Estado del código: los flujos de verificación por correo (código de 6 dígitos
> y enlace mágico) y de OAuth con Google ya existen en `/pedir` y en `/login`.
> El botón de Google aparece automáticamente cuando Supabase Auth lo reporta
> habilitado; no hace falta recompilar la APK (carga `/pedir` en vivo).

## 1. Verificación por correo con Brevo (SMTP de Supabase)

El SMTP integrado de Supabase limita a ~2 correos/hora y solo entrega a
miembros del proyecto. Brevo (plan gratis, ~300 correos/día) lo reemplaza sin
tocar código ni variables de Vercel.

### 1.1 Crear la cuenta y verificar el remitente

1. Crear una cuenta gratuita en <https://www.brevo.com> (con el correo del
   negocio).
2. En **Senders, Domains & Dedicated IPs → Senders**, agregar el correo que
   enviará los mensajes (por ejemplo `no-reply@tropigo.bo` o una cuenta de
   Gmail del negocio) y confirmar el código que llega a esa bandeja.
3. Cuando exista dominio propio, autenticarlo (DKIM/SPF) en la misma sección
   para mejorar la entrega y evitar spam.

### 1.2 Obtener las credenciales SMTP (no son la API key)

1. En Brevo: **Transactional → Settings → SMTP & API → pestaña SMTP**.
2. Copiar el **Login** (termina en `@smtp-brevo.com`).
3. Crear una **SMTP key** nueva: empieza con `xsmtpsib-...`.
   - Para Supabase se usa el **Login SMTP** y la **SMTP key**.
   - **No** usar la API key (`xkeysib-...`) ni el correo de la cuenta como
     usuario.

### 1.3 Cargar SMTP personalizado en Supabase

En el panel de Supabase del proyecto → **Authentication → Emails → SMTP
Settings** (o *Project Settings → Authentication → SMTP* según la versión del
panel):

| Campo | Valor |
|---|---|
| Enable Custom SMTP | Activado |
| Sender email | El remitente verificado en Brevo |
| Sender name | `TropiGO` |
| Host | `smtp-relay.brevo.com` |
| Port | `587` |
| Username | Login SMTP de Brevo (`...@smtp-brevo.com`) |
| Password | SMTP key de Brevo (`xsmtpsib-...`) |

Guardar. Supabase hace un envío de prueba; si falla, revisar que la SMTP key
esté activa y que el remitente figure como verificado en Brevo.

### 1.4 URLs de redirección y plantillas

En **Authentication → URL Configuration**:

- **Site URL:** `https://tropigo-ai.vercel.app`
- **Redirect URLs:**
  - `https://tropigo-ai.vercel.app/pedir`
  - `https://tropigo-ai.vercel.app/reset-password`
  - Para pruebas locales: `http://localhost:3000/pedir` (solo si se prueba en
    local; se puede quitar después).

El flujo de la app pide `POST /auth/v1/otp` con `redirect_to=https://tropigo-ai.vercel.app/pedir`,
por lo que Supabase usa la plantilla **Magic Link**. En **Authentication →
Email Templates → Magic Link**, traducirla al español e incluir el enlace y el
código de 6 dígitos (la puerta de `/pedir` acepta ambos):

```html
<h2>Tu acceso a TropiGO</h2>
<p>Hola, usa este código o el botón para verificar tu correo:</p>
<p style="font-size:28px;font-weight:800;letter-spacing:6px">Código: {{ .Token }}</p>
<p><a href="{{ .ConfirmationURL }}" style="display:inline-block;padding:12px 20px;background:#004D2E;color:#fff;border-radius:12px;text-decoration:none;font-weight:700">Confirmar mi correo</a></p>
<p style="color:#666;font-size:12px">Si no pediste este correo, puedes ignorarlo. TropiGO · Ivirgarzama</p>
```

Recomendado: personalizar también la plantilla de recuperación de contraseña
de Supabase si en el futuro se envía por correo (hoy la recuperación de la app
usa WhatsApp).

### 1.5 Probar

1. Abrir `/login` → **Crear mi cuenta** (o directo `/pedir?auth=register`).
2. Completar nombre, celular, correo y contraseña; elegir **Correo E-mail** y
   enviar.
3. Debe llegar un correo desde el remitente de Brevo (con diseño TropiGO).
   Tocar el botón y luego **“Ya toqué el enlace · Verificar ahora”**, o
   ingresar el código de 6 dígitos.
4. Resultado esperado: sesión iniciada como `Customer` con `verified: true` y
   `verifiedChannel: "EMAIL"`.
5. Si aparece “límite temporal de envíos” (429) esperar o usar WhatsApp; si
   aparece error de remitente no autorizado, el SMTP personalizado no quedó
   guardado.

## 2. Acceso con Google (Gmail)

### 2.1 Google Cloud Console

1. Entrar a <https://console.cloud.google.com> y crear (o elegir) un proyecto.
2. **APIs & Services → OAuth consent screen**:
   - User type: **External**.
   - App name: `TropiGO`; correo de soporte y de contacto: el del negocio.
   - Scopes: `email` y `profile` (los básicos; no requieren verificación
     adicional con estos datos).
   - Publicar la app en estado **Production** para que cualquier cliente pueda
     entrar (en *Testing* solo entran cuentas de prueba agregadas).
3. **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**.
   - Name: `TropiGO Web`.
   - **Authorized JavaScript origins:**
     - `https://tropigo-ai.vercel.app`
     - `http://localhost:3000` (opcional, pruebas locales)
   - **Authorized redirect URIs:**
     - La **Callback URL** que muestra Supabase al habilitar Google, con la
       forma `https://<PROJECT_REF>.supabase.co/auth/v1/callback`.
   - Guardar y copiar **Client ID** y **Client Secret**.

### 2.2 Habilitar Google en Supabase

1. En Supabase: **Authentication → Providers → Google**.
2. Activar el proveedor y pegar **Client ID** y **Client Secret**.
3. Copiar la **Callback URL** que muestra el panel y confirmar que coincide
   exactamente con la registrada en Google Cloud (un carácter distinto produce
   `redirect_uri_mismatch`).
4. Guardar.

### 2.3 Cómo se comporta la app

- `GET /api/public/customer-auth/me` consulta la configuración de Supabase y
  devuelve `channels.googleEnabled: true`.
- Con eso, el botón **Continuar con Google** aparece automáticamente en:
  - `/login` (acceso de clientes), y
  - la puerta de registro/login de `/pedir`.
- Al pulsarlo se abre Supabase OAuth; Google devuelve a Supabase y Supabase
  redirige a `https://tropigo-ai.vercel.app/pedir#access_token=...`.
- `/pedir` detecta el token en el hash, llama a
  `POST /api/public/customer-auth/supabase-verify`, crea o vincula la cuenta
  `CUSTOMER` con `verifiedChannel: "GOOGLE"` y deja la sesión iniciada.
- Si el correo de Google ya pertenece a una cuenta del CRM (staff, comercio o
  rider), el servidor responde `403 STAFF_ACCOUNT` y no modifica esa cuenta:
  esos roles entran por `/crm/login`.

### 2.4 Probar

1. Recargar `/login`: debe aparecer **Continuar con Google**.
2. Pulsar, elegir una cuenta de Gmail de prueba y aceptar.
3. Resultado esperado: vuelve a `/pedir` con sesión iniciada; en el CRM la
   conversación/cliente figura como verificado por Google y no se crea una
   segunda cuenta si el correo ya existía.
4. Revisar que un correo del equipo (`ADMIN`, `RIDER`, etc.) no pueda entrar
   por `/login` ni por Google: debe mostrar el aviso para usar `/crm/login`.

## 3. Seguridad

- El **Client Secret** de Google y la **SMTP key** de Brevo viven solo en
  Supabase. No pegarlos en `.env`, Vercel, la bóveda Obsidian ni el repo.
- No desactivar “Confirm email” en Supabase: la verificación es requisito para
  marcar al cliente como confiable.
- Si se filtra una SMTP key, revocarla en Brevo y generar otra; si se filtra el
  Client Secret, regenerarlo en Google Cloud y actualizarlo en Supabase.
- El rate limiting de la app (`send-code`, `verify-code`, `supabase-verify`)
  sigue activo; Brevo también aplica sus propios límites diarios.
