# prisma — schema y migraciones

## Comandos

```bash
npx prisma generate          # cliente (también corre en postinstall/build)
npx prisma migrate deploy    # aplica migraciones pendientes
npx prisma migrate dev       # solo desarrollo local
npx prisma studio            # explorador de datos
npm run db:seed              # SOLO base vacía; borra y recrea datos
```

## Reglas

1. **Nunca** `prisma migrate reset` sobre datos reales.
2. **Nunca** `db:seed` en producción ni en la BD local con pedidos reales.
3. Las migraciones nuevas son **aditivas** y van en una carpeta nueva:
   `prisma/migrations/YYYYMMDDHHMMSS_nombre/migration.sql`.
4. No edites una migración ya aplicada; crea otra.
5. No renombres tablas/columnas existentes por estética: hay datos y código
   desplegado.
6. Revisa el SQL antes de `migrate deploy`.

## Dominios del schema

| Grupo | Modelos |
|---|---|
| Identidad | `User`, `Profile`, `Session`, `PasswordResetToken` |
| Clientes | `Customer`, `UserAddress`, `PhoneVerification`, `CustomerMemoryFact`, `ConversationSummary` |
| Catálogo | `City`, `DeliveryZone`, `CommercialCategory`, `Merchant`, `MerchantBranch`, `MerchantSchedule`, `ProductCategory`, `Product`, `ProductImage`, `ProductVariant`, `ProductOptionGroup`, `ProductOptionItem`, `Service` |
| Pedidos | `Order`, `OrderQuote`, `OrderCounter`, `OrderItem`, `OrderStatusHistory`, `OrderDiscount`, `OrderRating` |
| Mototaxi | `Rider`, `RideTrip`, `RideStatusHistory` |
| Mensajería | `Conversation`, `Message`, `Channel`, `WhatsAppConfig`, `WorkerCommand`, `HandoffHistory` |
| IA | `AssistantConfig`, `KnowledgeBase`, `KnowledgeDocument`, `Faq` |
| Pagos | `PaymentRecord`, `RiderSettlement` |
| Fidelidad | `LoyaltyEvent`, `LoyaltyPrizeClaim` |
| Operación | `BusinessProfile`, `AgencyProfile`, `Promotion`, `ActivityLog`, `Integration`, `Appointment` |

## Migraciones actuales

| Carpeta | Tema |
|---|---|
| `20261110000000_init` | Baseline de producción. |
| `20261110010000_ride_fares_loyalty` | Tarifas y fidelidad. |
| `20261111000000_loyalty_rides` | Sellos por carreras. |
| `20261111120000_tracking_payments_distance` | Tracking, pagos y distancia. |
| `20261112150000_customer_ai_distance_payments` | Cliente, IA y pagos. |
| `20261112170000_fix_delivery_center_defaults` | Defaults del centro de delivery. |
| `20261116100000_phase_a_ai_metrics_survey` | Métricas y encuesta. |
| `20261117200000_public_riders_access_tokens` | Riders públicos y tokens. |
| `20261201120000_loyalty_prize_wheel` | Ruleta de premios. |
| `20261203120000_two_loyalty_wheels` | Dos ruletas. |
| `20261207120000_app_order_channel` | Pedidos desde la app. |
| `20261208130000_account_verification` | Verificación de cuentas. |

## Primer admin

No uses un script con contraseña hardcodeada. Usa:

```bash
npx tsx scripts/bootstrap-superadmin.ts admin@tudominio.com "Nombre" "ContraseñaFuerte"
```

El script se bloquea si ya existe un `SUPERADMIN`.

## Backups

- No incluyas la base local en Git (`data/`, `*.db`, `*.sqlite` están ignorados).
- Para respaldar: `pg_dump` y guardar el `.sql` en el archivo cifrado.
- Producción vive en Supabase; usa sus backups y exporta antes de una migración
  riesgosa.
