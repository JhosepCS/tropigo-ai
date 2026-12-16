# UX/UI y conversión

TropiGO usa un sistema **Minimalist Functional UI**, mobile-first y orientado a
conversión. La referencia visual congelada está en `src/app/design-system`; este
documento explica las reglas para aplicar el sistema sin improvisar.

## Principios

1. **Una acción principal por pantalla.** El usuario siempre sabe qué tocar.
2. **El precio nunca sorprende.** Envío, descuento y total se ven antes de
   confirmar.
3. **Menos pasos, menos fricción.** Checkout como invitado; el login no bloquea
   la primera compra.
4. **Todo se entiende sin leer mucho.** Textos cortos, verbos concretos,
   jerarquía clara.
5. **Mobile primero, dedos primero.** Áreas táctiles ≥ 44 px, acciones al
   alcance del pulgar.
6. **El estado siempre es visible.** Cargando, vacío, error y éxito tienen una
   representación explícita.
7. **Sin decoración que compita.** Nada de degradados, sombras fuertes,
   animaciones infinitas ni carruseles automáticos.

## Paleta

| Token | Hex | Uso |
|---|---|---|
| Fondo | `#FAF7F2` | Lienzo general. |
| Superficie | `#FFFFFF` | Tarjetas, hojas, modales. |
| Borde | `#EDE4D7` | Separadores y contornos. |
| Texto | `#2A1B2C` | Títulos y texto principal. |
| Texto secundario | `#7A6A75` | Ayudas, metadatos, placeholders. |
| Morado marca | `#402B42` | Identidad, encabezados, elementos de marca. |
| Amarillo acción | `#F5C22B` | Acción principal y estado “en línea”. |
| Naranja urgencia | `#C84B09` | Alertas, urgencia, cancelaciones. |
| Verde confirmar | `#004D2E` | Confirmar, éxito, pagado. |
| Amarillo suave | `#FDF2CC` | Fondos de aviso o destacado. |
| Verde suave | `#EAF3EC` | Éxito o disponible. |
| Morado suave | `#F4ECF5` | Selección o información. |
| Naranja suave | `#FBEADF` | Urgencia o pendiente. |

Reglas:

- El amarillo es para **acción principal**, no para texto pequeño sobre blanco
  (contraste insuficiente).
- El verde es para **confirmar/pagado**, no para botones secundarios.
- El naranja es para **urgencia real**; si todo es naranja, nada es urgente.
- No introduzcas colores nuevos sin actualizar este documento y el
  design-system.

## Tipografía

- Fuentes autoalojadas con `next/font/local` (`src/app/fonts/`); el build no
  depende de Google Fonts.
- Tamaño mínimo: **11 px** para metadatos; cuerpo 14–16 px; títulos 20–32 px.
- Peso: 600–700 para títulos y botones; 400–500 para cuerpo.
- Interlineado 1.4–1.6. Ancho de línea cómodo (máx. ~65 caracteres).
- No uses mayúsculas sostenidas en párrafos; sí en etiquetas cortas.

## Espaciado, bordes y sombras

- Escala base de 4/8 px: 4, 8, 12, 16, 24, 32, 48.
- Radios: 12–16 px en tarjetas y botones; 999 px solo en pills/avatares.
- Sombras: una sola, suave, para elevar hojas/modales. Si dudas, usa borde.
- Separadores de 1 px `#EDE4D7`; evita cajas dentro de cajas.

## Componentes

| Componente | Regla |
|---|---|
| Botón primario | Amarillo, texto oscuro, alto ≥ 48 px, ancho completo en mobile. |
| Botón confirmar | Verde, texto blanco; solo para la acción que cierra el flujo. |
| Botón secundario | Fondo blanco, borde `#EDE4D7`, texto `#2A1B2C`. |
| Botón destructivo | Naranja; confirmación explícita. |
| Input | Etiqueta visible arriba, ayuda debajo, error en texto (no solo color). |
| Tarjeta | Blanca, borde 1 px, radio 16 px, padding 16 px. |
| Badge de estado | Fondo suave + texto del color fuerte; nunca solo color. |
| Bottom sheet | Para filtros, variantes y confirmaciones; cierra con gesto y botón. |
| Toast | Éxito/error breve; no reemplaza la confirmación en pantalla. |
| Skeleton | Para cargas > 300 ms; evita saltos de layout. |

## Accesibilidad

- Área táctil mínima **44 × 44 px**, incluso si el icono es pequeño.
- Foco visible: anillo de 2 px con offset; no lo elimines con `outline: none`.
- Contraste mínimo WCAG AA (4.5:1 en texto normal).
- `aria-label` en iconos sin texto; `aria-current` en navegación activa.
- Formularios con `label` asociado, `inputmode` correcto y autocompletado.
- Errores anunciados con texto y, cuando aplique, `role="alert"`.
- No bloquees el zoom; no uses texto dentro de imágenes para información clave.
- Respeta `prefers-reduced-motion`.

## Checkout sin fricción

Orden recomendado en `/pedir`:

1. **Carrito:** items, cantidades, subtotal, envío estimado y total.
2. **Datos:** nombre y WhatsApp (prellenados si ya existen); dirección con mapa
   y referencia.
3. **Pago:** métodos con instrucciones y QR; monto exacto visible.
4. **Confirmación:** resumen, total, tiempo estimado y botón único.
5. **Éxito:** número de pedido, seguimiento y contacto.

Reglas no negociables:

- El total y el envío se muestran **antes** de pedir confirmación.
- Si falla la red, el carrito no se pierde y el reintento es idempotente.
- No pidas crear cuenta para comprar; ofrece guardar datos después.
- No ocultes costos en letra pequeña ni en un paso posterior.
- Si un comercio está cerrado o sin productos, dilo antes de armar el carrito.
- Si el pago es por QR, muestra monto, titular y referencia; permite copiar.
- El botón de confirmar se deshabilita mientras envía y muestra progreso.

## Referencia PedidosYa (case study UX/UI)

Se revisaron los archivos de investigación y rediseño de PedidosYa adjuntados por
el usuario (Coderhouse, 2022: research, hallazgos, wireframes y UI final). No se
copia su identidad visual; se extraen patrones de producto.

### Hallazgos de investigación

- **+40 usuarios** encuestados/entrevistados.
- Al elegir, pesan: **precio (41.2 %)**, **puntuación (29.4 %)**,
  **promociones (23.5 %)**, **costo de envío (11.8 %)** y **demora (35.3 %)**.
- **58.8 %** pide para 2 o más personas.
- **52.9 %** no recuerda que tiene un cupón de descuento.
- **47.3 %** no logra decidir en qué comercio pedir.
- **50 %** no encontró lo que buscaba con el buscador.
- **35.3 %** no encontró el producto que quería.
- **33.3 %** no supo en qué categoría estaba.
- **29.4 %** quisiera más días de descuento.
- **100 %** percibió la app lenta; **100 %** valoraría programar el pedido.

### Decisiones del rediseño

- Home personalizado (“Personalizá tu inicio”) con categorías visuales,
  sugerencias y “Volvé a disfrutar”.
- Buscador prominente y filtros claros.
- Cupones visibles y junto al carrito, no escondidos.
- Confirmación de dirección en mapa, con punto exacto.
- Seguimiento del pedido y ETA.
- Programación de pedidos.
- Sección de regalos y compra para otra persona.

### Qué aplica a TropiGO

| Hallazgo | Aplicación concreta |
|---|---|
| El precio manda | Mostrar subtotal, envío, descuento y total desde el carrito; nunca después. |
| El envío importa | Estimar envío por zona/distancia antes de confirmar; explicar el recargo. |
| La puntuación importa | Mostrar rating, tiempo de preparación y estado abierto/cerrado. |
| Promociones poco visibles | Cupón/promoción junto al total, con ahorro explícito; auto-aplicar la mejor. |
| No encuentran productos | Buscador siempre visible, sin acentos, con sinónimos y categorías claras. |
| No recuerdan cupones | Badge “Tenés un cupón” y aplicación automática cuando sea posible. |
| Piden para 2+ | Cantidades rápidas, “pedir para 2” y notas por item. |
| App lenta | Server Components, imágenes optimizadas, skeletons y menos JS en la primera carga. |
| Quieren programar | Campo de hora deseada en checkout (si el comercio lo permite). |
| Dirección confusa | Mapa con pin ajustable + referencia textual + “usar mi ubicación”. |

### Qué **no** copiar

- Su rojo corporativo y su identidad de marca.
- Ilustraciones grandes que empujan el contenido útil fuera de pantalla.
- Carruseles automáticos o infinitos.
- Flujos que obligan a registrarse antes de ver precios.
- Pantallas con múltiples CTAs del mismo peso.

## Checklist por pantalla

### `/pedir`

- [ ] Comercios abiertos y con productos visibles.
- [ ] Buscador y categorías en la primera pantalla.
- [ ] Precio, rating y tiempo visibles en cada tarjeta.
- [ ] Carrito persistente y editable.
- [ ] Envío y total antes de confirmar.
- [ ] Estados de carga, vacío y error.
- [ ] Checkout como invitado.
- [ ] Confirmación con número de pedido y seguimiento.

### `/seguimiento/[id]`

- [ ] Estado actual en lenguaje humano.
- [ ] Línea de progreso y ETA.
- [ ] Mapa con rider y destino.
- [ ] Datos del rider/vehículo y botón de contacto.
- [ ] Textos distintos para delivery y mototaxi.
- [ ] Manejo de pedido cancelado o finalizado.

### Panel del rider

- [ ] Ofertas con distancia, tarifa y vencimiento.
- [ ] Un solo botón primario por estado.
- [ ] GPS y conexión visibles.
- [ ] Ganancias y meta sin ruido.
- [ ] Vibración/sonido solo para eventos nuevos.
- [ ] Modo pausa claro y reversible.

### Panel del comercio

- [ ] Pedidos ordenados por urgencia.
- [ ] Tiempo de espera visible.
- [ ] Acciones aceptar / listo / cancelar inequívocas.
- [ ] Aviso sonoro solo para pedidos nuevos.
- [ ] Refresco sin perder el estado de la pantalla.

## Implementación

- Clases y tokens en `src/app/globals.css` y `src/components/ui/`.
- No dupliques estilos: si un patrón se repite, extrae un componente.
- No uses `!important` para corregir jerarquía.
- No agregues librerías de UI pesadas para un componente aislado.
- Prueba en 360 px, 390 px, 768 px y escritorio.
- Verifica teclado, foco y lectores de pantalla en los flujos críticos.
