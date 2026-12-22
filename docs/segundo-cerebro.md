# Segundo cerebro (Obsidian) y skills de OpenCode + Antigravity

TropiGO tiene una bóveda Obsidian que funciona como **índice de contexto,
decisiones y memoria de sesiones** para cualquier agente o modelo. No sustituye
al repo ni a `docs/`: la fuente de verdad sigue siendo el código y esta carpeta.
OpenCode y Antigravity comparten la misma bóveda y la misma skill global.

## Rutas

| Qué | Ruta |
|---|---|
| Bóveda | `C:\Users\CARRASCO\Documents\Obsidian Vault\Tropigo` |
| Entrada de la bóveda | `AGENTS.md` → `00 Inicio/Inicio.md` |
| Mapa por tarea | `00 Inicio/Mapa de contexto.md` |
| Protocolo en el repo (ambos agentes) | `AGENTS.md` → sección "Segundo cerebro (Obsidian)" |
| Regla always-on de Antigravity | `.agents/rules/tropigo-segundo-cerebro.md` |
| Config global de OpenCode | `C:\Users\CARRASCO\.config\opencode\opencode.jsonc` |
| Skills globales (Antigravity + OpenCode) | `C:\Users\CARRASCO\.gemini\config\skills` |

## Cómo leer (ahorro de tokens)

1. `AGENTS.md` del repo (ya se carga en cada sesión) → este documento si hace falta.
2. Bóveda: `AGENTS.md` → `00 Inicio/Inicio.md` → `00 Inicio/Mapa de contexto.md`.
3. Abrir **solo** la nota de la tarea. Si hace falta detalle, abrir el `fuente:`
   del frontmatter en el repo.
4. No leer toda la bóveda ni todo `docs/`.

Cada nota de la bóveda es un resumen breve con enlace al documento canónico; no
duplica reglas completas. Verificado con enlaces `[[...]]` sin huérfanas.

Tamaño actual: 32 notas (~47 KB en total, ~12k tokens si se leyera todo).
`Inicio.md` + `Mapa de contexto.md` suman ~1,000 tokens; una nota típica,
300–700 tokens. El ahorro está en abrir solo una nota y caer al `fuente:` cuando
haga falta detalle.

## Cómo escribir de vuelta

| Qué | Dónde |
|---|---|
| Decisión nueva | `05 Decisiones/NNNN título.md` (plantilla en `07 Plantillas/Decision.md`), enlazar en `Inicio.md` y anotar en `00 Inicio/Registro de cambios.md`. |
| Sesión relevante | `06 Sesiones/AAAA-MM-DD título.md` (plantilla `Sesion.md`). |
| Pendiente | `04 Operaciones/Pendientes operativos.md`. |
| Regla de negocio/UX | Primero el doc canónico de `docs/` en el mismo commit; en la bóveda solo si cambia el índice o la decisión. |
| Nota nueva | Enlazarla desde al menos otra nota (sin huérfanas). |

Reglas: no copiar documentos completos, no guardar secretos/tokens/contraseñas y
no borrar notas sin permiso.

## OpenCode y Antigravity (misma bóveda)

| Agente | Cómo se activa |
|---|---|
| **OpenCode** | `AGENTS.md` del repo se carga en cada sesión y apunta al protocolo; la skill `segundo-cerebro-tropigo` está registrada vía `~/.config/opencode/opencode.jsonc` (`skills: ["~/.gemini/config/skills"]`). |
| **Antigravity** | Regla always-on `.agents/rules/tropigo-segundo-cerebro.md` (frontmatter `trigger: always_on`) en el workspace + skill `segundo-cerebro-tropigo` en `~/.gemini/config/skills`. |

Ambos leen y escriben la bóveda como Markdown por filesystem. El protocolo es el
mismo: leer índice y una nota al empezar; al cerrar, guardar decisión/sesión y
pendientes, y responder en una línea qué se guardó.

## Skills en OpenCode y Antigravity

OpenCode v2.3.2 se configuró en `~/.config/opencode/opencode.jsonc`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "skills": ["~/.gemini/config/skills"]
}
```

- Las **40 skills** instaladas para Antigravity se registran sin copiarlas ni
  duplicarlas (una sola fuente de verdad).
- Se agregó la skill **`segundo-cerebro-tropigo`** en la misma carpeta global;
  total **41 skills** (40 + 1 propia). La anuncian OpenCode y Antigravity.
- OpenCode descubre skills globales en `~/.config/opencode/skills` y, con el
  array `skills`, en la ruta de Antigravity. En proyecto también buscaría
  `.opencode/skills`.

## MCP de Obsidian (opcional)

La bóveda es Markdown plano: cualquier agente con acceso a archivos la lee sin
MCP ni plugins. Al 2026-12-16 no hay MCP de Obsidian configurado
(`~/.gemini/config/mcp_config.json` está vacío y `opencode mcp list` no
reporta servidores). Si se quiere integración MCP:

1. Instalar y habilitar en Obsidian el plugin **Local REST API**.
2. Configurar el servidor en `mcp.servers` de `opencode.jsonc`.
3. Pasar la API key por variable de entorno, nunca en el repo.

## Replicar en otra PC

1. Copiar/crear `~/.config/opencode/opencode.jsonc` con el array `skills`.
2. Tener las 40 skills en `~/.gemini/config/skills` (o cambiar la ruta) y la
   skill `segundo-cerebro-tropigo`.
3. Copiar `.agents/rules/tropigo-segundo-cerebro.md` en el workspace para
   Antigravity (las reglas `.agents/rules/` no se versionan en git).
4. Copiar la bóveda a la ruta de `Documents\Obsidian Vault\Tropigo` y ajustar
   las rutas del repo si cambia la carpeta del proyecto.

## Verificación rápida

- `opencode --version` → v2.3.2.
- `opencode mcp list` → sin MCP (no es necesario para la bóveda).
- En una sesión de OpenCode, las skills disponibles deben listar las 40
  globales + `segundo-cerebro-tropigo`.
- En Antigravity, `.agents/rules/tropigo-segundo-cerebro.md` debe aparecer como
  regla `always_on` junto a `tropigo-identidad-ux.md`.
- Ante un cambio de reglas: `npx tsc --noEmit` y `npm run build` si se tocó
  código; si solo se tocó documentación, basta revisar enlaces.
