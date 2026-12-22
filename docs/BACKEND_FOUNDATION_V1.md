# Khaji Pakhsh — Backend Service Foundation V1

## Current baseline (2026-12-21)

- Approved frontend baseline remains feat/production-v1-hero-inquiry; the development branch is feature/backend-v1.
- Database implementation commit: 9fe9414c509d353955414a5361cba4146b96a2d5 (already pushed).
- Local development DB khaji_test in khaji-pg-test was upgraded through 0010: 35 public tables, 5 roles, 26 permissions, zero products at verification. All 11 migration hashes (LF/CRLF-equivalent as appropriate) and timestamps matched.
- Prior to upgrade, a custom-format backup was made and fully restored into a separate verification DB. Fresh and upgrade POC, populated legacy backfill, SQL/CMS/import guards, concurrency and direct Auth route regression passed. The backup is private and is not included in this repository.
- This status supersedes historical implementation-pending statements in DATABASE_SCHEMA_V1_2.md and its amendments. The design documents are retained; 0008–0010 and the owner-approved atomic unit/price amendment govern later pricing behavior. Historical SQL migrations must not be rewritten.
- This patch changes no DB schema, migration, seed, dependency, public page, or existing Auth helper. It adds reusable server-side building blocks, not production catalog or pricing endpoints.

## Architecture and usage

Use a modular monolith under Next.js App Router. Database pooling and Drizzle remain in src/db/client.ts, Auth and the initial RBAC gate in src/lib/admin-access.ts. New code belongs under src/server/core and, for business features, src/server/modules/<module>. App Router handlers are only HTTP adapters; admin UI must never access the DB directly.

- contracts.ts: stable error codes, sanitized SQLSTATE mapping, exact positive safe-decimal conversion, AND permission check and safe audit/JSON DTO contracts.
- http.ts: generated request IDs, no-store JSON envelope, bounded JSON body reader, Zod safe validation, trusted-origin verification for unsafe cookie-authenticated requests, and generic sanitized error mapping. Call runAdminApi for protected HTTP routes. It does NOT authenticate or authorize; the handler must call the appropriate service guard. Never mutate data on GET, HEAD or OPTIONS. Excel upload/multipart is not implemented and must get its own limits/parser.
- admin-service.ts: authorizeAdminRead uses the actual existing centralized Auth helper and checks explicit permissions. Protected reads may not bypass this gate. Do not return an AdminPrincipal directly (contains internal session identity). runAdminMutation accepts real request headers, explicit nonempty required permissions, request context, and a callback executed inside one Drizzle transaction. It rechecks active account, valid session, and grant rows under shared row locks before business writes. Every successful mutation must return one or more allowlisted audit events. Mutation data must be JSON-safe before commit; invalid result or audit rolls back. A no-op needs an explicitly designed business policy; do not silently bypass the audit contract.
- All business writes inside the callback must use the provided tx, not global db/pool. Do not use global DB queries, commit/rollback manually, make external network/file side effects, or perform long-running imports inside the callback. A DB commit and its Audit Log are atomic. Audit snapshots must be explicit allowlists; the key filter is only a backstop, not a guarantee of secret detection. Never place passwords, credential hashes, tokens, cookies, connection strings or sensitive raw uploads in audit/response data.
- Return external IDs and integer prices as canonical decimal strings. The current schema uses bigint mode:number; parsing rejects values outside Number.MAX_SAFE_INTEGER rather than rounding. A future requirement for full PostgreSQL int8 needs a separately reviewed type migration/adapter. Amount clearing/null and zero handling are domain-specific, not supplied by the generic positive-integer helper.
- Lock order: current admin user -> current session -> grant rows -> module business locks. Future role-management paths must follow compatible lock order. Pricing/import must retain batch then ascending product IDs, product before price, as required by V1.2. No automatic retry of mutations: concurrent failures surface retryable conflict and the client must refresh/revalidate. These checks do not replace database constraints.
- Trusted origin is BETTER_AUTH_URL.origin, the same environment setting already used by Better Auth. Missing/foreign Origin on unsafe requests is denied; server-only internal callers use service guards directly. Real reverse-proxy/TLS verification remains a deployment task.

## Error and response contract

Success: {"data": <JSON DTO>, "requestId": "<server-generated UUID>"}
Failure: {"error": {"code": "...", "message": "...", "issues": [...]}, "requestId": "..."}
Both include Cache-Control: no-store and X-Request-Id. Error issues are optional and have field path/code only. Never return driver detail, SQL text or input values.

HTTP statuses: 400 malformed request; 401 authentication; 403 permission/origin; 404 not found; 409 data or concurrent conflict; 413 oversized JSON; 415 unsupported media type; 422 validation; 500 unexpected/internal. Generic unknown constraints/errors are not automatically labeled validation. Domain modules may add specific safe contracts later.

## Test and acceptance gate

From the repository root, after installation, run:

    npm.cmd run typecheck
    node --conditions=react-server --import tsx --test tests/backend/foundation.unit.test.ts
    docker start khaji-v12-official-23d9cb81d3
    node tests/backend/run-foundation-integration.mjs

The integration runner verifies the pinned official container, one loopback-only port, baseline migrations and PostgreSQL 16, creates a randomly named disposable database, migrates it from zero, uses synthetic credentials and real Auth route handlers, and removes only that DB. It does not read .env.local, connect to khaji_test, or test real HTTP/TLS. It refuses to use another container. The test mutation uses site_settings exclusively in the disposable DB as a harmless fixture; no production settings endpoint is added.

Cloud validation against the exact repository's TypeScript sources and package lock: typecheck passed; 9 unit tests passed; the integration test passed on a separate local PostgreSQL 16.16 fresh database through 0010, including observed blocking and denial on concurrent role-grant revocation. Owner-side Windows validation on 2026-12-22: TypeScript PASS, unit tests 9/9 PASS, isolated Docker integration PASS. Original databases retained. No production deployment or independent security audit is claimed.

## Next increment

P7 admin shell/real authenticated access, followed by catalog service and pricing/import service development (P8). Apply this foundation incrementally; do not introduce a generic CRUD repository, microservices, new DB, or new framework. The current schema, D1–D7, row-level units, owner-approved atomic pricing, controlled CMS, existing RBAC roles and frontend baseline stay fixed. Production endpoints, actual import preview/revalidation/apply, CMS bootstrap, administrator management, public queries and HTTP/TLS/E2E validations are still pending.
