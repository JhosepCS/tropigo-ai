# Publicación en Play Store (APK `bo.tropigo.app`)

Checklist operativo para llevar la app cliente de TropiGO a Google Play. La
misma APK sirve para clientes, comercios y repartidores mediante enlaces por
token; **no** se crea una segunda app.

## Estado actual

| Requisito | Estado |
|---|---|
| Paquete `bo.tropigo.app` | Listo |
| WebView a `https://tropigo-ai.vercel.app/pedir` | Listo |
| HTTPS obligatorio (`cleartext: false`, `allowMixedContent: false`) | Listo |
| Iconos PWA/Android y metadatos OG | Listo |
| Política de privacidad pública | Listo: `/privacidad` |
| App Links (`/.well-known/assetlinks.json`) | Listo con huella **debug** |
| Firma de release (upload key) | Pendiente: generar keystore propio |
| Huella SHA-256 de Play App Signing en `assetlinks.json` | Pendiente al crear la app en Play Console |
| Eliminación de cuenta desde la app y la web | **Pendiente obligatoria** antes de enviar a revisión |
| Cuenta de Play Console | Pendiente de confirmar |

## 1. Firma de release

El keystore de producción **nunca** se sube al repo. Guárdalo fuera del
proyecto y respalda la contraseña en un gestor de secretos.

```powershell
keytool -genkeypair -v -keystore "$env:USERPROFILE\Keys\tropigo-release.jks" `
  -alias tropigo -keyalg RSA -keysize 2048 -validity 10000
```

Crear `android/keystore.properties` (ya está en `.gitignore`):

```properties
storeFile=C:\\Users\\TU_USUARIO\\Keys\\tropigo-release.jks
storePassword=TU_CONTRASENA
keyAlias=tropigo
keyPassword=TU_CONTRASENA
```

`android/app/build.gradle` lee ese archivo automáticamente para `release`; si
no existe, `assembleDebug` sigue funcionando como siempre para desarrollo.

## 2. Compilar el AAB

Antes de cada envío, subir las versiones en `android/app/build.gradle`:

```gradle
versionCode 4        // entero, siempre mayor al anterior
versionName "1.3"
```

Luego:

```powershell
npx cap sync android
cd android
.\gradlew.bat bundleRelease --console=plain
```

Salida esperada:
`android/app/build/outputs/bundle/release/app-release.aab`.

Verificar la firma del APK/AAB según corresponda:

```powershell
keytool -list -v -keystore "$env:USERPROFILE\Keys\tropigo-release.jks" -alias tropigo
```

Google Play exige **Android App Bundle (`.aab`)**, no un APK universal, para
publicaciones nuevas.

## 3. App Links y `assetlinks.json`

`public/.well-known/assetlinks.json` debe contener la huella SHA-256 de la
clave con la que Google Play firma la app (Play App Signing, visible en
**Play Console → Configuración → Integridad de la app**). Si además instalas
el AAB/APK de release directamente en un teléfono de prueba, agrega también la
huella de tu upload key. Formato:

```json
"sha256_cert_fingerprints": [
  "AA:BB:...:11",
  "CC:DD:...:22"
]
```

Después de actualizar `assetlinks.json`, hacer push a `main` y esperar el
deploy de Vercel antes de probar los enlaces `/repartidor/acceso`,
`/comercio/acceso`, `/trabajadores` y `/seguimiento`.

## 4. Ficha y declaraciones en Play Console

1. **Crear app:** nombre `TropiGO`, idioma predeterminado español (Bolivia),
   app gratuita, categoría principal sugerida: Compras o Estilo de vida.
2. **Contenido de la app:**
   - Política de privacidad: `https://tropigo-ai.vercel.app/privacidad`.
   - **Seguridad de los datos:** declarar nombre, teléfono, correo (si se
     registra), direcciones e historial de pedidos, ubicación aproximada y
     precisa, e información de compras. Todo se transmite cifrado (HTTPS).
     Existe una función de eliminación de cuenta (requisito Play).
   - Anuncios: no.
   - Clasificación de contenido: cuestionario normal de app de compras.
   - Público objetivo: mayores de 18 años; no dirigida a niños.
   - Permisos sensibles:
     - Ubicación en primer plano: dirección de entrega y seguimiento.
     - Ubicación en segundo plano (`RiderLocationService`, servicio en primer
       plano): solo para repartidores en turno; explicar en la declaración de
       permisos de ubicación de Play Console.
     - Cámara: foto de comprobante de pago y QR.
     - Notificaciones: avisos de pedidos/ofertas.
3. **Recursos de la ficha:** icono 512×512 (usar `public/icons/icon-512.png`),
   gráfico destacado 1024×500, al menos 2 capturas de teléfono de `/pedir` y
   del seguimiento, descripción corta y completa.
4. **Enlaces:** sitio web `https://tropigo-ai.vercel.app`, correo y teléfono
   de soporte (WhatsApp 57770679).

## 5. Pruebas antes de producción

1. Subir el `.aab` a **Prueba interna**.
2. Instalar con el enlace de Play, no con `adb install` del APK de debug.
3. Probar en un teléfono real: login cliente, pedido de prueba, pago QR,
   seguimiento, abrir enlace de comercio y enlace de rider desde WhatsApp,
   permiso de ubicación del rider y servicio en primer plano.
4. Revisar el **Informe previo al lanzamiento** de Play Console.
5. Promover a producción con despliegue gradual (por ejemplo 10% → 50% → 100%).

## 6. Pendiente obligatorio antes de enviar

Google Play exige que cualquier app que permita crear cuentas ofrezca
eliminación de cuenta **dentro de la app** y un enlace web para solicitarla.
TropiGO todavía no tiene ese flujo: implementarlo (por ejemplo, desde Perfil →
Eliminar mi cuenta y una página pública de solicitud) antes de enviar la
primera versión a revisión. Mantener el historial de pedidos necesario por
obligaciones contables y anonimizar los datos personales.
