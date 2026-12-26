# P8 — Catalog and Pricing

Builds on approved P8.1 category/brand CRUD, the shared error dialog, P7 protected admin shell, foundation services and DB V1.2 migrations 0000–0010. No changes to existing product-independent files, migrations, public site or npm dependencies.

## Implemented
- /admin/products: create, edit, search/filter, pagination, select up to 25 and atomic activation/deactivation, unit with arbitrary valid label, primary category, optional brand, up to 30 additional categories. DB-generated KHJ code, inactive by default, internal non-indexed draft identity (no public product URL).
- Initial price is optional, requires prices.create_initial in addition to product rights, and always registers history. Catalog-only users get existence flag but not current amount; product edits cannot change existing price except explicit, authorized atomic unit+replacement operation. Same numeric amount with changed unit is historized.
- /admin/prices: current-price listing, change or clear price, explicit confirmation; /admin/history: append-only price history with actor, timestamp, source, batch and old/new units. Rollback adds an event; only same-unit restoration is supported, including null old amount.
- XLSX product create and price update: strict headers and mode separation, row-level errors, preview, persisted original private file and batch/row snapshots, all-or-nothing apply, generated code mapping CSV, batch history for its creator. Effective row unit = row value if provided else file default. Original column value (nullable) and file default stored separately. No price-update matching by name. No fuzzy matching or automatic merge. Exact duplicates on manual create require explicit confirmation; in bulk create they require correction of the input.
- Audit is transactionally bundled with mutations. Import audit covers preview and batch execution and each changed product or price. No-op prices may be applied without new history (they do not represent a price change).
- No hard deletion for products: preserve identifiers/history through deactivation. P8.1 retains existing rules for category and brand deletion.

## HTTP contracts
All use no-store responses, generated request IDs, origin verification for writes, runtime schema validation, exact permission codes, safe error responses and shared transaction/auth lock infrastructure.
- GET/POST/PATCH/PUT /api/admin/products: list/create/edit/status.
- GET/PATCH/POST /api/admin/pricing: history/manual price or clear/rollback.
- GET/POST/PUT /api/admin/imports: list or details/validation/apply. Batch GET and apply are restricted to its creator and current permissions.
- Amounts and identifiers are positive decimal strings in the existing safe-integer contract; null means deliberately unset price.
- Product version hashes include last history identifier, timestamp and extra categories. Price update preview snapshots history identifier, amount and unit; locked per-product checks reject ABA and any stale row. Apply sorted product locks, batch row lock, and name locks for creation; database constraints enforce valid->applied lifecycle. Audit and changed records roll back together.

## Permissions
Product read requires products.read, write also products.write. Initial price requires prices.create_initial. Existing price write requires products.read, prices.read, prices.write. Price import additionally requires prices.import; create import requires products.import in addition to product write, and prices.create_initial if any initial price is present. Category and brand chooser UI relies on matching read permission. All mutations recheck live grants in the transaction.

## XLSX/storage limits and deployment
Custom bounded OOXML reader, no execution of formulas/macros, no ZIP filesystem extraction, external entity resolution or remote fetching. Accepts single visible worksheet and supported strings/decimal values; rejects incompatible workbook structures. 512 KiB compressed, 250 non-empty data rows, bounded decompression and XML nesting, ZIP CRC validation. Keep column headers unchanged and use the provided workbook templates. Original XLSX stored in an owner-private folder; file metadata/hash attached to DB batch; no public serving endpoint. KHAJI_PRIVATE_IMPORT_DIR must be configured as a persistent private deployment volume, not in public. Back up files with DB, monitor size, do not delete stored imports casually. A process crash between file write and DB transaction may leave a private orphan, to be reconciled operationally. No new npm dependencies.
Public price table integration is P10; CMS/media/navigation P9. User-approved test DB remains unchanged by installation and disposable integration tests.
