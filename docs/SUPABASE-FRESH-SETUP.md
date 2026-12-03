# Fresh Supabase setup

This imports the local public catalog and creates one ADMIN. It imports no former users, orders, reviews, carts, sessions, audit logs or private settings. It does not erase Neon. The application continues to use Prisma and its existing authentication.

## Prepare the project

1. Create a new Supabase PostgreSQL project. This app uses server-side Prisma rather than the Data API. The schema initializer creates the tables and restricts public API access in the same transaction; the unused Data API may also be disabled in project settings.
2. Copy the transaction pooler URL (port 6543) into local `.env` as `DATABASE_URL`. For this Prisma 6 project, add `pgbouncer=true&connection_limit=2&sslmode=require` to its query parameters.
3. Set `DATABASE_URL_UNPOOLED` to the session pooler URL (port 5432), or the direct URL when IPv6 is available. Both URLs must refer to the same new project. Use the same server credential and keep it private.
4. Set `FRESH_ADMIN_EMAIL`, `FRESH_ADMIN_PASSWORD` (at least 12 characters and at most 72 UTF-8 bytes), and optionally `FRESH_ADMIN_NAME` and `FRESH_BUSINESS_NAME` locally. These are application login credentials, separate from the database password. Keep the existing strong `AUTH_SECRET`; old accounts are not imported, so their cookies do not resolve to a user in the fresh database.

Official connection instructions: [Supabase with Prisma](https://supabase.com/docs/guides/database/prisma). The current guide also covers a dedicated Prisma database role. This repository keeps its existing Prisma 6 schema configuration rather than adopting Prisma 7 configuration.

## Import

The validated `prisma/fresh-catalog.json` now contains 369 retained products, categories, subcategories and 464 manifest rows. It matches the owned catalog export and uses local images. Retired Jack's inventory is excluded. Keep the matching `public/images` files with the catalog. Review actual payment instructions, prices, availability and business settings before launch.

```powershell
node --env-file=.env --import tsx scripts/check-new-supabase.ts
# Only on a NEW Supabase project before application tables exist:
node --env-file=.env --import tsx scripts/initialize-supabase-schema.ts
npm.cmd run db:fresh
npm.cmd run db:fresh:verify
```

The bootstrap checks every application table and refuses a nonempty database. It runs the import in a transaction, creates one admin, enables RLS on application tables, and revokes Data API roles' table privileges. It never deletes records or imports demo accounts. Server connections must use the table owner or a suitable privileged Prisma role. Do not run `db:seed` or `setup`: those older demo commands delete existing application data.

Schema initialization creates tables and enables RLS/restricts public API access in the same transaction. Bootstrap keeps pickup disabled and initializes business contacts/live chat from `STORE_EMAIL` (or `EMAIL_TO`), `STORE_PHONE`, `STORE_WHATSAPP` and `NEXT_PUBLIC_SMARTSUPP_KEY`. Other settings start from defaults; former private records are not copied.

After success and a live login check, record the admin password securely and remove the one-time `FRESH_ADMIN_PASSWORD` from `.env`. Restart an existing development server after changing database URLs so its cached Prisma client uses the new connection. Photos remain local assets, with existing Cloudinary configuration retained for future uploads.

The local-only `scripts/check-live-supabase.ts` verifies actual form sign-in, admin pages, product → temporary cart → checkout, Zelle/Chime and WhatsApp. It sends no email, creates no order, keeps credentials/cookies in memory and deletes its test cart. Run with `node --env-file=.env --import tsx scripts/check-live-supabase.ts` against an isolated local preview on port 3107 while the setup credentials are still available.

## Deployment

Set both new database URLs (including application pooler parameters) and the existing `AUTH_SECRET` in the hosting environment. Do not deploy bootstrap credentials. Test before redirecting production traffic, then regenerate the Merchant feed and sitemap with their export commands. Database provisioning and a live login/checkout test must succeed before declaring the migration complete. Database setup itself does not deploy the site or change DNS.

Public browsing currently uses the query caching and pagination changes. Serving the entire catalog independently of PostgreSQL is a separate, unfinished change; generating this import snapshot does not switch public pages to static storage.

## Rebuilding the snapshot

`npm.cmd run catalog:prepare-fresh` rebuilds from the local original `prisma/export.json` (ignored/private), the three supplier snapshots, Merchant feed and approved photo mappings. Only public category/product/manifest fields are allowlisted. Existing snapshot SKUs are retained. This command is not needed on deployment.
