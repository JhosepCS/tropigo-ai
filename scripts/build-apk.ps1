# Genera la APK de TropiGO lista para publicar en public/tropigo.apk.
#
# La APK es un WebView a https://tropigo-ai.vercel.app/pedir; este script:
#   1. sincroniza el proyecto Android,
#   2. compila en modo debug,
#   3. vuelve a alinear el APK (AGP 8.13 inserta relleno de 64 KB por entrada
#      que infla el archivo de ~4 MB a ~18 MB) y
#   4. firma con el keystore de debug.
#
# Uso: powershell -ExecutionPolicy Bypass -File scripts/build-apk.ps1

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$sdk = $env:ANDROID_HOME
if (-not $sdk) { $sdk = $env:ANDROID_SDK_ROOT }
if (-not $sdk) { $sdk = "$env:LOCALAPPDATA\Android\Sdk" }

$buildTools = Get-ChildItem "$sdk\build-tools" -Directory |
  Sort-Object { [version]$_.Name } -Descending |
  Select-Object -First 1
if (-not $buildTools) { throw "No se encontraron build-tools en $sdk" }

$keystore = "$env:USERPROFILE\.android\debug.keystore"
if (-not (Test-Path $keystore)) { throw "Falta el keystore de debug: $keystore" }

$apk = "$root\android\app\build\outputs\apk\debug\app-debug.apk"
$aligned = "$env:TEMP\tropigo-aligned.apk"
$final = "$root\public\tropigo.apk"

Push-Location $root
try {
  npx cap sync android
  Push-Location "$root\android"
  try {
    .\gradlew.bat assembleDebug --console=plain
  } finally { Pop-Location }

  & "$($buildTools.FullName)\zipalign.exe" -f -p 4 $apk $aligned
  & "$($buildTools.FullName)\apksigner.bat" sign `
    --v4-signing-enabled false `
    --ks $keystore --ks-pass pass:android --ks-key-alias androiddebugkey `
    --key-pass pass:android --out $final $aligned

  & "$($buildTools.FullName)\apksigner.bat" verify --print-certs $final | Select-Object -First 3
  & "$($buildTools.FullName)\aapt.exe" dump badging $final | Select-String "package:"
  Get-Item $final | Select-Object FullName, Length
} finally {
  Pop-Location
  Remove-Item $aligned -ErrorAction SilentlyContinue
}
