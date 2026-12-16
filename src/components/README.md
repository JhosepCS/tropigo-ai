# src/components — componentes compartidos

Componentes reutilizables entre rutas. La UI específica de una pantalla vive en
`src/app/<ruta>/`; aquí solo va lo que se usa en dos o más lugares.

| Carpeta | Contenido |
|---|---|
| `ui/` | Primitivas: `button`, `input`, `select`, `textarea`, `card`, `badge`, `alert`, `modal`, `table`, `spinner`, `empty-state`, `image-uploader`, `logo`. |
| `accounts/` | Tarjetas de perfil y verificación telefónica (`phone-verification.tsx`). |
| `dashboard/` | Topbar y guía de página del CRM. |
| `landing/` | Header de la portada. |
| `map/` | `ivirgarzama-map.tsx`: mapa, ruta, moto y marcadores. |
| `pedir/` | `customer-auth-gate.tsx` y utilidades visuales del checkout. |

## Reglas

- Reutiliza `ui/` antes de crear un componente nuevo.
- No metas lógica de negocio aquí: recibe datos y callbacks por props.
- `"use client"` solo si el componente usa estado, eventos o APIs del navegador.
- Mantén las clases del sistema visual (`docs/ux.md`); no inventes tokens.
- Los componentes de mapa deben funcionar sin API key de Google.
- Si un componente crece > 400 líneas, evalúa dividirlo por responsabilidad.
