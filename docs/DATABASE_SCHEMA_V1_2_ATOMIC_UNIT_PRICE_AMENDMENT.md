# DATABASE SCHEMA V1.2 — Atomic Sale-Unit & Price Amendment

**Status:** Approved by the project owner; implementation patch prepared, isolated validation pending.
**Base:** `poc/schema-v1-2` at `6f5476626abc7c596e2e5e0d2babde0e7c1bc4e8`
**Migration:** `0008_atomic-product-unit-price-history.sql`

## Decision

For a product that already has a current price, changing `products.sale_unit` is an atomic price-and-unit operation. The operation must provide the replacement price, even when the numeric amount remains unchanged. A product with no current price may change its sale unit without a price-history event.

## Schema changes

`price_history` gains:

- `old_sale_unit TEXT NOT NULL`
- `new_sale_unit TEXT NOT NULL`
- `change_transaction_id BIGINT NOT NULL DEFAULT txid_current()` — internal transaction identity used by integrity triggers; not a business-facing identifier.

The existing `price_history_changed_ck` becomes true when either the amount or sale unit changes. New checks reject blank units and reject a unit change unless both old and new amounts are present.

The migration stops if `price_history` already contains rows. Historical sale units cannot be truthfully reconstructed from the current product unit. Do not backfill historical units from current catalog data. If a future target has history rows, prepare an explicit evidence-based historical mapping before migration.

## Transaction contract

All price writes use this order within one transaction:

1. Lock `products` row (`FOR UPDATE`).
2. Lock existing `product_prices` row (`FOR UPDATE`, if present).
3. Insert `price_history` with exact old/new amounts and old/new sale units.
4. Update `products.sale_unit` if it changed.
5. Insert/update/delete `product_prices` as appropriate.
6. Commit.

The DB guards enforce:

- a history insert's old unit and old amount match the locked current state;
- a priced product's sale-unit change has a matching history row in the same transaction;
- every current-price INSERT/UPDATE/DELETE has a matching history row in the same transaction;
- deferred final state matches the history row's new unit and new amount (or confirms the price row is absent for a clear operation).

The internal transaction ID is assigned by PostgreSQL in the BEFORE INSERT trigger. This avoids using a caller-controlled custom GUC as an integrity boundary. Service-level authorization is still mandatory; database triggers do not replace RBAC.

## Event rules

| Event | Old amount | New amount | Old unit | New unit |
|---|---:|---:|---|---|
| Initial price | NULL | positive | current | current |
| Price update | positive | positive | same | same |
| Unit + price change | positive | positive | previous | new |
| Clear price | positive | NULL | same | same |
| Unit change while no price exists | no history row | no history row | n/a | current unit updated |

A unit change always requires a non-NULL replacement price. When a current price exists, the BEFORE INSERT guard also requires the old amount to match that current price (and therefore be non-NULL). If no current price exists, the unit may be changed in the same transaction that records the initial price. A same-number replacement price is valid when the unit changes because the unit itself changes the meaning of the amount.

## RBAC

The server service requires both existing permissions: `products.write` and `prices.write`. The current default role matrix therefore grants this operation to `super_admin` only. Do not silently add either permission to Catalog Manager or Price Manager.

## Excel behavior

No change to the approved Excel workflows:

- `product_create`: per-row `raw_sale_unit` wins; batch `default_sale_unit` is fallback only. Initial price history records the effective unit in both unit snapshot columns.
- `price_update`: cannot change product sale unit; old/new history units are identical.

## Rollback

Rollback is a new append-only history event. It restores both the previous amount and previous sale unit. Earlier history rows are never updated or deleted.

## Validation gates

- Drizzle typecheck and `drizzle-kit check`.
- `drizzle-kit generate` must report no additional schema diff after snapshot 0008 is installed.
- The upgraded isolated database applies migration 0008; a separate fresh-clone check remains a validation gate.
- Regression: direct unit change on a priced product rejected; valid atomic change accepted; same numeric amount + different unit accepted; direct price update without history rejected; history-only write rejected at deferred check; transaction rollback restores amount/unit/history; clear-price and no-price unit change work.
- Re-run the existing SQL/CMS/Auth regression against disposable clones.

No development or production database is modified by this patch. Migration 0008 is not approved for a live database until isolated tests pass and the owner explicitly approves execution.
