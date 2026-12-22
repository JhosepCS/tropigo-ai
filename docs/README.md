# Documentación de TropiGO

Esta carpeta concentra el contexto que **no** debe cargarse en cada sesión.
`AGENTS.md` es el índice corto; aquí está el detalle.

> **Regla de oro:** no leas todo. Busca tu tarea en la tabla y abre solo el
> documento necesario. Si actualizas una regla de negocio, actualiza también el
> documento correspondiente en el mismo commit.

## Lectura mínima

| Situación | Orden recomendado |
|---|---|
| Primera vez en el proyecto | `AGENTS.md` → `arquitectura.md` → `estado-actual.md` |
| Vas a tocar código de pedidos | `reglas-negocio.md` → `arquitectura.md` |
| Vas a diseñar una pantalla | `ux.md` → `estado-actual.md` |
| Vas a desplegar | `operaciones/despliegue.md` |
| Hay un problema de WhatsApp | `operaciones/whatsapp.md` |
| Hay un problema de datos o entorno | `operaciones/entorno-y-datos.md` |
| Un pedido no encuentra repartidor | `operaciones/despacho-automatico.md` |
| Vas a tocar el mapa orientativo o registrar negocios | `operaciones/mapa-orientativo.md` |

## Mapa de documentos

| Documento | Qué responde | Cuándo leerlo |
|---|---|---|
| [`arquitectura.md`](arquitectura.md) | Capas, carpetas, flujos, modelo de datos, autenticación y convenciones. | Antes de agregar una ruta, un servicio o un modelo. |
| [`estado-actual.md`](estado-actual.md) | Qué está implementado, qué falta y qué no se debe tocar. | Para saber si algo ya existe antes de construirlo. |
| [`reglas-negocio.md`](reglas-negocio.md) | Estados, precios, fidelidad, tarifas, pagos, liquidaciones y notificaciones. | Antes de cambiar cualquier lógica de dominio. |
| [`ux.md`](ux.md) | Paleta, tipografía, componentes, accesibilidad, checkout y aprendizajes de PedidosYa. | Antes de tocar UI o conversión. |
| [`operaciones/despliegue.md`](operaciones/despliegue.md) | Vercel, Render, Docker, GHCR, APK, migraciones y rollback. | Antes de desplegar o compilar. |
| [`operaciones/whatsapp.md`](operaciones/whatsapp.md) | Baileys, Meta Cloud API, worker, LID, keep-alive y diagnósticos. | Antes de tocar mensajería. |
| [`operaciones/despacho-automatico.md`](operaciones/despacho-automatico.md) | Ofertas con vencimiento, tick cada minuto y cola de excepciones. | Antes de tocar asignación de pedidos. |
| [`operaciones/mapa-orientativo.md`](operaciones/mapa-orientativo.md) | Directorio `MapPlace` de Ivirgarzama, APIs, permisos, logos y UI del mapa. | Antes de tocar la sección Mapa o registrar negocios. |
| [`operaciones/entorno-y-datos.md`](operaciones/entorno-y-datos.md) | Variables de entorno, Supabase, migraciones, backups y seguridad. | Al configurar una máquina o rotar claves. |
| [`operaciones/correo-y-google.md`](operaciones/correo-y-google.md) | SMTP de Brevo en Supabase, plantilla de correo, OAuth de Google y pruebas. | Al activar verificación por correo o “Continuar con Google”. |
| [`operaciones/play-store.md`](operaciones/play-store.md) | Firma release, AAB, App Links y checklist de Play Console. | Antes de publicar o actualizar la APK en Play Store. |
| [`operaciones/primeros-pasos.md`](operaciones/primeros-pasos.md) | Onboarding en una PC nueva. | Al clonar el proyecto por primera vez. |
| [`planes/mejoras-opencode.md`](planes/mejoras-opencode.md) | Plan histórico de 8 mejoras del asistente (Fase A/B). | Solo si vas a implementar una de esas mejoras. |
| [`planes/refactor-modular.md`](planes/refactor-modular.md) | Plan para dividir los archivos gigantes sin romper lógica. | Antes de un refactor estructural. |
| [`archivo/`](archivo/) | Documentos de noviembre 2026. | Contexto histórico; **no** es la fuente vigente. |
| [`segundo-cerebro.md`](segundo-cerebro.md) | Bóveda Obsidian compartida por OpenCode y Antigravity, skills y protocolo de ahorro de tokens. | Al iniciar en el proyecto o configurar agentes. |

## Convenciones de esta documentación

- **Fuente de verdad:** el código y el schema actuales. Si un documento viejo
  contradice al código, gana el código y hay que corregir el documento.
- **Un tema, un documento.** No dupliques reglas: enlaza.
- **Fechas:** los documentos de estado llevan mes/año. Los históricos van a
  `archivo/` con una nota al inicio.
- **Sin secretos:** nunca escribas contraseñas, tokens ni cadenas de conexión
  reales. Usa nombres de variables.
- **Cambios de comportamiento:** actualiza el doc en el mismo commit que el
  código.

## Datos rápidos

- Producción: <https://tropigo-ai.vercel.app>
- Worker: <https://tropigo-whatsapp-worker.onrender.com>
- Health del worker: `/health`
- Tipo de cambio de la app: una sola APK `bo.tropigo.app`
- Zona horaria de negocio: Bolivia (`America/La_Paz`, UTC-4)
