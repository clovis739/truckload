# Development admin, authentication and email verification

Audit date: 2 December 2026. Business details and inventory content remain development fixtures pending the owner's CSV.

## Verified behavior

- Owner (`ADMIN`) has all administrative permissions. Inventory, promotions, overview and analytics now include partner inventory across seller records. Managers/editors retain their existing permissions and store scope. Current database roles are checked server-side; demoted accounts cannot keep owner access through an old cookie.
- Authentication checks exercise the actual actions with isolated fixtures, real bcrypt and real signed JWTs: registration, duplicate registration, login failures/success, logout, redirect validation, throttling, password changes and reset links.
- Reset tokens are random, stored only as SHA-256 digests, expire, and can be redeemed once. The token claim and password write share a transaction. Parallel redemption and rollback on write failure are tested. Both customer email links and owner-generated customer links use the same format.
- Password changes/resets invalidate existing login sessions and outstanding reset links. Existing cookies from before this change require signing in again. Old reset URLs must be requested again. No database migration is needed.
- Shipping requires recorded payment, confirmation and tracking for freight. A payment method named `CARD` never proves payment. Legacy NET30 orders retain their explicit credit exception. The legacy order action delegates to the guarded workflow.
- Email request formatting, reply-to fallback, idempotency headers, HTML/templates, order notification triggers and sanitized provider failures are checked without sending messages. The payment email checks cover order confirmations and enabled payment instructions.

## Email verification

After the owner updated the Resend configuration, the provider accepted a setup test and three branded template previews (welcome, password reset and shipping) sent to the configured sales inbox. No accounts, real reset tokens or orders were created by these previews. The live inbox receipt still requires confirmation by the recipient.

The read-only `/domains` endpoint returned 401 even though actual sending succeeded. Domain-list denial alone must not be treated as proof of an invalid sending key. The diagnostic now handles 401/403 as inconclusive for sending permission. Do not infer inbox delivery from a successful mocked test or an accepted provider request.

Branding/contact information is managed under Site settings. Resend key, sender, notification inbox and canonical application URL use `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_TO` and `APP_URL`. Those environment values are server-side and are not editable through public forms.

## Inventory cleanup

All 244 identified Jack's/Jax listings are drafts and unfeatured; 169 required changes during this cleanup. Their five existing order references were retained. All 350 non-Jax products were preserved. The prepared deployment catalog also excludes the 244 Jax products; the catalog preparation script no longer imports the Jax source snapshot. A local rollback record is in ignored `tmp/jax-retirement-1796215548244.json`.

`scripts/retire-jax-inventory.ts` previews by default. `--apply` archives matches without deleting order history. Do not run a full demo seed against the current inventory.

## Current limits

- There is no partner self-service seller portal. Owners can manage partner listings centrally; legacy seller URLs redirect to storefront/contact pages. Independent partner listing/delivery accounts require a separate implementation.
- Rate limits are process-local. Shared limits will be needed for reliable throttling across multiple deployment instances.
- Refunds are handled outside the site. Marking a Zelle/Chime payment received is an admin action, not automatic provider reconciliation.
- Production compilation, type checking and static page generation passed in `.next-verify`. Local production HTTP checks verified the login/reset forms and anonymous admin denial. These checks do not represent a full visual/browser acceptance test or proof of inbox delivery.

## Repeat checks

```powershell
npm run security:check
npm run auth:check
npm run admin:check
npm run orders:check
node --import tsx scripts/check-email-client.ts
npm run emails:logos:check
npm run email:check
npm run email:provider  # read-only network request; sends nothing
node --env-file=.env --import tsx scripts/test-email-templates.ts  # render/check previews without sending
node scripts/check-auth-http.mjs http://localhost:3107  # with a local production preview running
```

For an isolated production build, set `$env:PALLET_BUILD_DIR='.next-verify'` before `npm run build`. The build needs network access to its configured database and external font sources. Nothing is deployed by these commands.
