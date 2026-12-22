# Khaji Pakhsh — P7 Admin Shell

Baseline: feature/backend-v1, ea7ec75fdd30daff8716818ff8c301b959163a0d. Schema V1.2 through migration 0010 and the existing shared service foundation remain unchanged. The owner-approved V1.6 local prototype is the visual reference: RTL, Tahoma-style typography, white/gold surfaces, right-hand navigation and dashboard panels. The fixed public frontend is untouched.

## Delivered

- /admin/login: real email/password sign-in using the existing Better Auth route allowlist. No signup, password reset, demo role switch or synthetic account on the main DB. Credentials stay in the form and are sent only to the same-origin authentication endpoint. Login errors are generic; rate limiting remains enforced by Auth.
- /admin: protected dashboard, actual current display name/roles, permission-filtered navigation, actual DB counts only when the corresponding domain read permission is granted; price-less count requires both products.read and prices.read. Latest audit activity is available only with audit.read, with action/type/time only (no before/after snapshots). No demo business data.
- /admin/[section]: permission-gated placeholders, not actual CRUD. The menu and independent page-level guards use the same explicit permission map. Direct unauthorized section access returns not-found; an authenticated user without an assigned/usable role gets a dedicated denial page. Full-document navigations (no Next Link prefetch for these admin pages) re-read current session and RBAC. No permission grants based on the role name or a wildcard.
- Real POST sign-out via the existing Better Auth allowlist; client navigation uses fixed paths. No session token, session ID or entire AdminPrincipal is passed as UI props. Client menu filtering is UX only; page-side guards are authoritative. Search searches only the accessible navigation list. Mobile sidebar, responsive dashboard and keyboard Escape dismissal.
- The prototype's existing menu grouping is preserved. An explicit SEO item uses the existing seo.manage permission. Legacy price-list publication endpoints are not re-enabled. Future modules are clearly marked pending.
- No changes to migrations, schema, role seeds, dependencies, public UI, auth helper or existing API handlers.

## Security operating mode

Real HTTP development-mode testing exposed a Next 15 development React Server Components debug trace containing a synthetic request's raw Cookie header. Production build tests did not expose it. Therefore P7 deliberately refuses all admin session/page rendering in next dev: /admin, /admin/login and authorized section routes redirect to /admin/dev-mode before reading request headers. That page instructs the operator to build and start the production-mode application. It has no authenticated data. The public website may still be developed in next dev. For real administrator credentials, run only the production-mode build locally. This is a conservative execution-mode choice, not a database/Auth change.

Production pages are force-dynamic, no-store, and noindex. Session expiry, live role changes and disabled-account behavior are governed by the existing centralized admin-access helper. Browser back/forward cached shell renders are reloaded. No polling to extend the idle timer. Real HTTPS/TLS, reverse-proxy and deployment security remain outstanding.

## Validation

- TypeScript and 12 unit tests passed (9 existing foundation tests, 3 admin navigation tests).
- Real isolated PostgreSQL 16 fresh migration chain 0000–0010.
- Real Next production build and actual HTTP requests: anonymous redirect, real sign-in cookie, private/no-store dashboard, menu and metric permission isolation, direct unauthorized route denial, no role handling, live role revocation, disabled-account denial, foreign-origin logout denial, sign-out revocation, timeout and no cookie in production HTML or RSC payload; synthetic audit snapshot contents are not serialized.
- Direct dev-mode guard regression confirms login, dashboard and module routes redirect without serializing a synthetic Cookie.
- Windows Docker test remains owner-side acceptance: tests/backend/run-admin-http-integration.mjs verifies the pinned official container, loopback-only connection, baseline migrations, creates random disposable DB and a temporary application copy outside the main worktree, builds/starts production Next on a random loopback port, runs synthetic HTTP tests, terminates its test process and drops only the disposable DB. It does not read .env.local or use khaji_test.
- Actual Chromium browser login, dashboard and responsive mobile navigation tested against the isolated production build. Owner-side visual acceptance and real HTTPS deployment are separate gates; no production deployment or independent security audit is asserted.

## Running the local admin shell

Stop any existing dev or start process on the intended port. Check that .env.local has DATABASE_URL for khaji_test and BETTER_AUTH_URL for the intended local origin (do not print credentials).
Run npm.cmd run build and npm.cmd run start -- --hostname 127.0.0.1 --port 3000 if BETTER_AUTH_URL matches localhost:3000 or 127.0.0.1:3000. Use the exact configured origin in your browser and open /admin/login. Existing administrator credentials are required. If no active authorized administrator exists, stop and use the separately reviewed bootstrap procedure. No default credentials, no automatic account creation.

## Remaining work

P8: catalog/product/brand/category and pricing/import services and forms. P9: CMS revisions, publication, media, navigation, SEO and related business rules. Full administrator management, audit-history UI, settings, backups, real HTTPS/E2E and deployment remain future work. Do not treat visible pending navigation pages as completed modules. D1–D7 and the atomic unit/price decision remain binding.
