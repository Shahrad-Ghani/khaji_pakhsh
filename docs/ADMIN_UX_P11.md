# KHAJI — P11: refinement of the admin and public content workflow

## Baseline and compatibility
Apply on feature/backend-v1 after approved P8/P9 commit c8091b4 and P10 + Persian URL fix. No migration, data reset, reseed, bootstrap or change to the approved database schema. Existing rich-text document version 1 stays readable; optional format fields and controlled block variants extend it. Existing test content is retained.

## CMS
- Page type names and explanations; filters by type/status, category, creator and recency; direct category/brand page management and public-link action.
- One visual rich editor per text block: selection-based bold, italic, underline, headings, controlled family/size/color, alignment, paragraph direction, lists, links, undo/redo. Safe structured JSON; no arbitrary HTML. Paste from Word is **plain text**, then apply formatting in the toolbar. RTL default; LTR supported. The native browser editor uses contenteditable and browser formatting commands, so browser behavior can vary.
- Article/static/landing: reorder blocks, text, image, live price table, Aparat video link/ID, FAQ, contact CTA, media gallery, simple content table, link card. Fixed home/category/brand/contact templates retain their approved layout and required slots.
- Featured image distinct from image blocks; preview and snippet, optional SEO OG override. Saved revisions have an authenticated rendered-template preview. Unsaved preview uses a simplified rendering; it is not the final public layout. Draft autosave defaults on, saving only the validated current revision; publishing is always deliberate.
- Published direct children, articles assigned to a category and published catalog subcategories become discoverable from their parent page. Drafts are excluded. Existing navigation, public assets and old URL redirects kept.

## Catalog and prices
- Category/brand public status, direct editor & view links, visual media selection, controlled WebP conversion, multi-file upload with per-image results, dependency counts before deletion and informative errors.
- Products export filtered codes/name/category/brand/unit/status as CSV/XLSX; price included only with prices.read. Price manager downloads a populated 250-row worksheet with product code, editable amount, product name/unit and original amount. Change only amount, blank skip on enriched templates. All values represented as strings to keep exact digits; CSV neutralizes formula prefix. Upload uses existing validation, preview and atomic import service; informational cells ignored. Empty import is rejected. Product create template remains independent.
- History filters by actor/source/date/category/brand; change percentage only if both prices exist and unit unchanged; export current page. Existing atomic replacement, stale preview and audit protections preserved.

## System
- Users: creation, roles (only roles within actor's permission set), activate/deactivate, reset long password and invalidate sessions, revoke sessions; exact users.manage policy; no self-lockout or removing last active super_admin. Email is immutable. No password in response or audit. Password reset is an admin-issued password, not an emailed reset feature.
- Audit: paginated, searchable by action/actor/date; structured before/after with secret-key redaction.
- Backups: explicit secure external directory, PostgreSQL custom dump via native pg_dump/pg_restore or verified loopback Docker container; exported DB snapshot; file manifests with SHA-256, byte sizes, and referenced private image/import files; incomplete backups never reported as complete. No restore button (operators must restore to an isolated fresh database and validate first). No backup browsing/download on public routes. Schedule via OS task scheduler and operator script. The application cannot guarantee system ACLs, offsite encryption or retention: configure those on the VPS.
- Navigation: sibling up/down reorder atomically, visible-menu order preview, existing targets and version guards. More controlled error reasons. Settings forms and public navigation links; responsive admin refinements.

## Local backup configuration (optional)
Do **not** put a password or real database dump in Git. For Windows Docker local testing, add to .env.local (choose a private directory outside the project, restrict NTFS permissions):
KHAJI_BACKUP_DIR=C:/Users/Shahrad/Desktop/khaji-private-backups
KHAJI_BACKUP_DOCKER_CONTAINER=khaji-pg-test

For VPS use PG16 client tools (pg_dump, pg_restore), and a private persistent directory mode 0700 owned by the application user, outside the app. KHAJI_PG_DUMP/KHAJI_PG_RESTORE can specify absolute trusted executables. Private media/import directories must be persisted too. Actual restore verification is a separate operator drill; never restore to a DB in use. Backup is intentionally fail-closed if a referenced legacy file is absent. Backup creation is synchronous; allow enough time and free disk space. Schedule only after manually verifying one backup and restore, using:
node --conditions=react-server --import tsx scripts/backup-p11.ts --db khaji_test
Do not enable backup automation or run restore before testing the configuration on a disposable DB.

## Acceptance
1. Run npm.cmd run typecheck and the unit tests (see ZIP README).
2. Run tests/backend/run-p11-http-integration.mjs --browser --backup on the official isolated PostgreSQL container. It creates a new disposable database and temporary Next workspace and deletes only that database when complete. --browser requires Playwright/Chromium available to Node. No access to khaji_test.
3. Manual use of test admin account: create category and publish through the editor, create a Persian article under it, format text, add video + image, check private preview, public parent discovery, unpublish and verify article disappears. Confirm changes survive refresh; check mobile, focus, selection, stale versions and meaningful errors.
4. Check media conversion/status, export price workbook and reimport a changed amount only in the test database, read price history; check both role-limited and full administration.
5. Verify backup configuration and actual restore to a new disposable DB, including files and auth/price history, before enabling automated backup on the VPS.
