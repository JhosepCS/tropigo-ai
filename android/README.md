# android — APK de TropiGO

App Capacitor que envuelve la web de producción. Es **una sola APK** para
clientes y trabajadores: todos usan la misma app y entran por sus enlaces.

## Identidad

- Paquete: `bo.tropigo.app`
- Nombre: `TropiGO`
- `webDir`: `android-shell` (evita empaquetar imágenes y el propio APK).
- `server.url`: `https://tropigo-ai.vercel.app/pedir`
- Versión actual: `versionCode 3` (`1.2`).

## Estructura relevante

```
android/app/src/main/java/bo/tropigo/app/
  MainActivity.java          # WebView + App Links
  RiderLocationService.java  # GPS en segundo plano
  TropiGOLocationBridge.java # Puente JS ↔ Android
```

- La web llama a `window.TropiGOLocation.start(token)`, `stop()` e
  `isRunning()`.
- El servicio es de tipo `location`, sigue enviando con la pantalla apagada y
  muestra una notificación con botón **Detener**.
- Permisos: `FOREGROUND_SERVICE_LOCATION`, `POST_NOTIFICATIONS`, ubicación.

## App Links

`public/.well-known/assetlinks.json` verifica:

- `/repartidor/acceso`
- `/comercio/acceso`
- `/trabajadores`
- `/seguimiento`

Si cambia el keystore, actualiza la huella SHA-256. Si no, los enlaces abren el
navegador en vez de la app.

## Compilar

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-apk.ps1
```

El script:

1. `npx cap sync android`.
2. `assembleDebug`.
3. `zipalign`.
4. Firma con el keystore de debug.
5. Copia a `public/tropigo.apk`.

El APK se sirve en `https://tropigo-ai.vercel.app/tropigo.apk`.

## Reglas

- No crear una segunda APK para trabajadores sin pedido explícito.
- No cambiar `appId` ni el keystore sin actualizar App Links, versiones y
  documentación.
- No commitear `android/app/build/`, `.gradle/` ni keystores.
- Probar siempre en un teléfono real: GPS, notificaciones, batería y enlaces.
- En Xiaomi/Redmi/Oppo/Realme, configurar TropiGO en batería **Sin
  restricciones** para que el GPS de fondo no se corte.

## Problemas frecuentes

| Síntoma | Causa | Acción |
|---|---|---|
| El enlace abre el navegador | App Links no verificados | Revisar `assetlinks.json` y la huella. |
| El GPS se detiene | Ahorro de batería del fabricante | Batería sin restricciones. |
| La app muestra una web vieja | Caché de WebView | Cerrar y abrir; revisar `server.url`. |
| El APK pesa 18 MB | Se publicó `app-debug.apk` sin zipalign | Usar `build-apk.ps1`. |
| No compila | SDK/JDK faltante | Instalar Android Studio y JDK 17. |
