# Portolan International Courier Platform

Portolan is an international courier and shipment management platform built with the Next.js App Router, React, PostgreSQL, and Drizzle ORM.

It includes:

- A public booking, calculator, tracking, service, FAQ, journal, and contact experience
- Customer registration, sign-in, MFA, addresses, bookings, shipments, payments, and support
- Admin areas for customers, staff, shipments, pickups, payments, reports, settings, and audit records
- Courier assignments and delivery workflows
- PostgreSQL-backed uploads and configuration
- Optional Stripe, NOWPayments, Resend, Twilio, Turnstile, and carrier integrations

## Technology

- Next.js 16 App Router
- React 19
- TypeScript
- PostgreSQL
- Drizzle ORM and Drizzle Kit
- Tailwind CSS 4
- i18next for the supported user-interface languages

## Requirements

- Node.js 20.9 or newer
- npm
- PostgreSQL

The Apache/MySQL components from XAMPP are not sufficient for this application. It requires PostgreSQL and does not need XAMPP Apache or MySQL to run.

## Local setup on Windows

Open PowerShell in the project directory:

```powershell
cd C:\xampps\htdocs\shipping
```

### 1. Install dependencies

```powershell
npm install
```

### 2. Create a PostgreSQL database

If PostgreSQL is installed and `psql` is available, create a database with:

```powershell
psql -U postgres -c "CREATE DATABASE shipping;"
```

Use an existing database and user instead if PostgreSQL is already managed elsewhere.

### 3. Configure environment variables

Create the local environment file:

```powershell
Copy-Item .env.example .env.local
```

Set at least `DATABASE_URL` in `.env.local`. For a local PostgreSQL instance, a typical value is:

```dotenv
DATABASE_URL=postgresql://postgres:your_password@localhost:5432/shipping
```

Set a stable application secret and the public address:

```dotenv
APP_URL=http://localhost:3000
APP_SECRET=replace_with_a_long_random_value
CRON_SECRET=replace_with_a_different_long_random_value
```

A long random value can be generated with Node.js:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Never commit `.env.local` or any real API credentials.

### 4. Configure initial accounts

The seed process only creates an initial account when that account's password is set. Add strong passwords to the desired entries in `.env.local`:

```dotenv
SEED_ADMIN_PASSWORD=choose-a-strong-password
SEED_FINANCE_PASSWORD=choose-a-strong-password
SEED_COURIER_PASSWORD=choose-a-strong-password
SEED_CUSTOMER_PASSWORD=choose-a-strong-password
```

Demo shipments are enabled by default. Set this to disable them:

```dotenv
SEED_DEMO=false
```

If `SEED_DEMO` is omitted or not set to `false`, demonstration shipments are created for an available demo customer.

### 5. Start the development server

```powershell
npm run dev
```

Open <http://localhost:3000>.

The application applies versioned Drizzle migrations and seeds configuration, countries, starter content, roles, locations, rates, and optional initial accounts on first use. The health endpoint also performs database setup:

<http://localhost:3000/api/health>

## Environment variables

The repository includes `.env.example` as the complete configuration template.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Required PostgreSQL connection string |
| `APP_URL` | Public site address used in email links and webhooks |
| `APP_SECRET` | Encrypts MFA secrets and signs application access tokens |
| `CRON_SECRET` | Protects the scheduled `/api/cron` endpoint |
| `SEED_ADMIN_PASSWORD` | Creates the initial admin account |
| `SEED_FINANCE_PASSWORD` | Creates the initial finance account |
| `SEED_COURIER_PASSWORD` | Creates the initial courier account |
| `SEED_CUSTOMER_PASSWORD` | Creates the initial customer account |
| `SEED_DEMO` | Set to `false` to skip demonstration shipments |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe Checkout and webhook integration |
| `NOWPAYMENTS_API_KEY`, `NOWPAYMENTS_IPN_SECRET` | NOWPayments and webhook integration |
| `MANUAL_CRYPTO_NAME`, `MANUAL_CRYPTO_WALLET_ADDRESS` | Enables the separate manual crypto option when set with the quote settings below |
| `MANUAL_CRYPTO_NETWORK` | Optional network label shown to the payer; set it whenever the asset requires a specific network |
| `MANUAL_CRYPTO_INVOICE_CURRENCY`, `MANUAL_CRYPTO_PER_FIAT_UNIT` | Required invoice currency and fixed crypto-units-per-fiat-unit rate for the manual quote |
| `MANUAL_CRYPTO_DECIMALS` | Optional displayed precision, from 0 to 18; defaults to 8 |
| `MANUAL_CRYPTO_QR_PAYLOAD` | Optional wallet-specific QR payload with `{{address}}`, `{{amount}}`, `{{currency}}` placeholders; defaults to the wallet address |
| `RESEND_API_KEY`, `EMAIL_FROM` | Transactional email |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` | SMS notifications |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare account protection |
| `DHL_API_KEY` | DHL carrier integration |
| `FEDEX_CLIENT_ID`, `FEDEX_CLIENT_SECRET` | FedEx carrier integration |
| `UPS_CLIENT_ID`, `UPS_CLIENT_SECRET` | UPS carrier integration |

Optional integrations may remain empty during local development. Open **Admin -> System** to review missing required configuration.

Manual crypto checkout only appears for invoices in `MANUAL_CRYPTO_INVOICE_CURRENCY`. The rate is a fixed operator-supplied quote (crypto units per one fiat unit), not a live exchange rate; update it deliberately and use the same compatible asset/network as the wallet. The payment records a snapshot of the quote and wallet details. Manual bank and crypto submissions remain unverified until finance approves them. Proof uploads accept JPG/PNG only, are capped at 5 MB, checked by file signature, decoded and re-encoded with Sharp, and are served only to the payer or staff with payment-verification access. Seeded `payment_approved` and `payment_declined` templates cover manual decisions; provider-confirmed payments continue using `payment_received`.

## Initial routes

| Area | Route |
| --- | --- |
| Public website | `/` |
| Sign in | `/login` |
| Register | `/register` |
| Customer dashboard | `/dashboard` |
| Admin workspace | `/admin` |
| Courier workspace | `/courier` |
| Shipment tracking | `/track` |
| Booking calculator | `/calculator` |
| Health check | `/api/health` |

## Shipment route map

The tracking map uses Leaflet with OpenStreetMap tiles. It connects the origin, confirmed scan locations, and destination; connecting lines are approximate and do not represent live GPS or an actual carrier route. The origin and destination markers are shown at country level.

The default tile source is OpenStreetMap's public tile server. It requires visible attribution and is best-effort, without a service-level guarantee; production traffic may need a hosted or self-managed tile provider. Set `NEXT_PUBLIC_MAP_TILE_URL` to a compatible `{z}/{x}/{y}` tile URL template to change providers. Map tile requests expose the viewed map areas to that provider.

## Database workflows

The database schema is defined in `src/db/schema.ts`. Migrations are stored in `drizzle/`.

After changing the schema, generate a migration:

```powershell
npx drizzle-kit generate
```

Commit the generated SQL and metadata files under `drizzle/`.

The running application automatically:

1. Checks the PostgreSQL connection
2. Applies versioned migrations when migration history does not already exist
3. Seeds configuration if the database has not been seeded
4. Re-applies safe starter updates such as the country catalog and notification templates

Drizzle's migration UI and other database tooling can be launched with:

```powershell
npx drizzle-kit studio
```

## NPM scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Create a production build |
| `npm run start` | Start the built application |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run TypeScript type checking |

## Production build

Set production values for `.env.local` or the hosting provider, then run:

```powershell
npm run build
npm run start
```

Before deployment:

1. Set `DATABASE_URL`, `APP_URL`, `APP_SECRET`, and `CRON_SECRET`
2. Replace every seeded password
3. Set `SEED_DEMO=false`
4. Configure Turnstile in production
5. Replace starter company, bank, tax, customs, exchange, location, and pricing data
6. Configure Stripe, NOWPayments, email, SMS, and carriers as needed
7. Review all policy pages
8. Configure `pg_dump` backups and test a restore
9. Schedule `GET /api/cron` every 5 to 15 minutes with an `Authorization: Bearer <CRON_SECRET>` header

Example cron request:

```powershell
Invoke-RestMethod `
  -Uri "https://your-domain.example/api/cron" `
  -Headers @{ Authorization = "Bearer $env:CRON_SECRET" }
```

In production, `/api/health` should verify database connectivity and allow startup seeding.

## Where things live

| Area | Path |
| --- | --- |
| Design tokens and global styles | `src/app/globals.css` |
| Database schema and seed logic | `src/db/schema.ts`, `src/db/seed.ts` |
| Shipment tracking map | `src/components/route-map.tsx` |
| Drizzle migrations | `drizzle/` |
| Shipment, payment, carrier, and notification services | `src/lib/services/` |
| Shipment statuses and transitions | `src/lib/status.ts` |
| Authorised form actions | `src/app/actions/` |
| Public site | `src/app/(site)/` |
| Authentication | `src/app/(auth)/` |
| Customer dashboard | `src/app/dashboard/` |
| Admin workspace | `src/app/admin/` |
| Courier workspace | `src/app/courier/` |
| API routes | `src/app/api/` |

## Supported languages

The language selector supports English, Simplified Chinese, Spanish, French, German, Portuguese, Arabic, Japanese, Korean, and Russian. Language resources are maintained in `src/lib/i18n.ts`; the selected language is stored in the `NEXT_LOCALE` cookie.

Database and CMS content is translated when a matching catalog entry exists. Otherwise, it remains in its source language.

## Business rules

- Money is stored as a decimal with a currency and calculated in integer cents.
- A payment is recorded only through a signed provider webhook, a direct provider lookup, or a finance user entering a bank statement reference.
- A tracking number exists only after payment or for an approved business account.
- A shipment with an unpaid blocking charge cannot proceed to delivery.
- Delivery requires proof of delivery.
- Payment card numbers and carrier or gateway secrets are never stored.
