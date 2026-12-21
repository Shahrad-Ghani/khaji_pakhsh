-- KHAJI V1.2 amendment: atomic product sale-unit + current-price changes.
-- Append-only migration 0008. Never rewrite migrations 0000-0007.
--> statement-breakpoint
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM public.price_history) THEN
        RAISE EXCEPTION USING
            ERRCODE = '55000',
            MESSAGE = 'Migration 0008 stopped: price_history contains rows and historical sale units cannot be inferred safely';
    END IF;
END
$$;
--> statement-breakpoint
ALTER TABLE public.price_history
    ADD COLUMN old_sale_unit text NOT NULL,
    ADD COLUMN new_sale_unit text NOT NULL,
    ADD COLUMN change_transaction_id bigint DEFAULT txid_current() NOT NULL;
--> statement-breakpoint
ALTER TABLE public.price_history
    DROP CONSTRAINT price_history_changed_ck;
--> statement-breakpoint
ALTER TABLE public.price_history
    ADD CONSTRAINT price_history_changed_ck
        CHECK (
            old_amount_toman IS DISTINCT FROM new_amount_toman
            OR old_sale_unit IS DISTINCT FROM new_sale_unit
        ),
    ADD CONSTRAINT price_history_old_sale_unit_ck
        CHECK (
            old_sale_unit = btrim(old_sale_unit)
            AND old_sale_unit ~ '[^[:space:]]'
        ),
    ADD CONSTRAINT price_history_new_sale_unit_ck
        CHECK (
            new_sale_unit = btrim(new_sale_unit)
            AND new_sale_unit ~ '[^[:space:]]'
        ),
    ADD CONSTRAINT price_history_unit_change_requires_new_price_ck
        CHECK (
            old_sale_unit = new_sale_unit
            OR new_amount_toman IS NOT NULL
        );
--> statement-breakpoint
COMMENT ON COLUMN public.price_history.change_transaction_id IS
    'Internal PostgreSQL transaction identifier used by atomic price/history integrity triggers.';
--> statement-breakpoint

-- A history row must describe the real state immediately before the operation.
-- The trigger locks in the canonical order: product first, then current price.
CREATE OR REPLACE FUNCTION public.khaji_v12_price_history_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_current_unit text;
    v_current_amount bigint;
    v_has_price boolean;
BEGIN
    SELECT p.sale_unit
      INTO v_current_unit
      FROM public.products p
     WHERE p.id = NEW.product_id
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Price history product does not exist';
    END IF;

    IF NEW.old_sale_unit IS DISTINCT FROM v_current_unit THEN
        RAISE EXCEPTION 'Price history old sale unit does not match current product unit';
    END IF;

    SELECT pp.amount_toman
      INTO v_current_amount
      FROM public.product_prices pp
     WHERE pp.product_id = NEW.product_id
     FOR UPDATE;

    v_has_price := FOUND;

    IF v_has_price THEN
        IF NEW.old_amount_toman IS DISTINCT FROM v_current_amount THEN
            RAISE EXCEPTION 'Price history old amount does not match current product price';
        END IF;
    ELSIF NEW.old_amount_toman IS NOT NULL THEN
        RAISE EXCEPTION 'Price history claims an old price but product has no current price';
    END IF;

    -- These values are DB-authored, not caller-controlled transaction markers.
    NEW.change_transaction_id := txid_current();
    NEW.changed_at := transaction_timestamp();
    RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER khaji_v12_price_history_guard
BEFORE INSERT ON public.price_history
FOR EACH ROW
EXECUTE FUNCTION public.khaji_v12_price_history_guard();
--> statement-breakpoint

-- A priced product cannot change unit unless a matching history row was
-- inserted earlier in this same transaction and contains a replacement price.
CREATE OR REPLACE FUNCTION public.khaji_v12_product_sale_unit_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_current_amount bigint;
BEGIN
    IF NEW.sale_unit IS NOT DISTINCT FROM OLD.sale_unit THEN
        RETURN NEW;
    END IF;

    SELECT pp.amount_toman
      INTO v_current_amount
      FROM public.product_prices pp
     WHERE pp.product_id = OLD.id
     FOR UPDATE;

    IF FOUND THEN
        IF NOT EXISTS (
            SELECT 1
              FROM public.price_history h
             WHERE h.product_id = OLD.id
               AND h.change_transaction_id = txid_current()
               AND h.old_sale_unit = OLD.sale_unit
               AND h.new_sale_unit = NEW.sale_unit
               AND h.old_amount_toman = v_current_amount
               AND h.new_amount_toman IS NOT NULL
        ) THEN
            RAISE EXCEPTION 'Changing sale unit of a priced product requires an atomic price-history record';
        END IF;
    END IF;

    RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER khaji_v12_product_sale_unit_guard
BEFORE UPDATE OF sale_unit ON public.products
FOR EACH ROW
EXECUTE FUNCTION public.khaji_v12_product_sale_unit_guard();
--> statement-breakpoint

-- Every insert/update/delete of the current price must have a matching history
-- row in the same transaction. Invalid/duplicate values are left to their
-- native CHECK/UNIQUE constraints so existing error semantics remain useful.
CREATE OR REPLACE FUNCTION public.khaji_v12_product_price_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_product_id bigint;
    v_old_amount bigint;
    v_new_amount bigint;
    v_unit text;
    v_actor bigint;
BEGIN
    IF TG_OP = 'INSERT' THEN
        v_product_id := NEW.product_id;
        v_old_amount := NULL;
        v_new_amount := NEW.amount_toman;
        v_actor := NEW.updated_by;

        -- Let the primary-key constraint report duplicate current-price rows.
        IF EXISTS (
            SELECT 1 FROM public.product_prices pp
             WHERE pp.product_id = NEW.product_id
        ) THEN
            RETURN NEW;
        END IF;
    ELSIF TG_OP = 'UPDATE' THEN
        IF NEW.product_id IS DISTINCT FROM OLD.product_id THEN
            RAISE EXCEPTION 'Product price cannot be moved to another product';
        END IF;
        v_product_id := NEW.product_id;
        v_old_amount := OLD.amount_toman;
        v_new_amount := NEW.amount_toman;
        v_actor := NEW.updated_by;
    ELSE
        v_product_id := OLD.product_id;
        v_old_amount := OLD.amount_toman;
        v_new_amount := NULL;
        v_actor := NULL;
    END IF;

    -- Preserve the existing positive-amount CHECK as the source of SQLSTATE 23514.
    IF v_new_amount IS NOT NULL AND v_new_amount <= 0 THEN
        IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
    END IF;

    SELECT p.sale_unit
      INTO v_unit
      FROM public.products p
     WHERE p.id = v_product_id
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Product price references a missing product';
    END IF;

    IF NOT EXISTS (
        SELECT 1
          FROM public.price_history h
         WHERE h.product_id = v_product_id
           AND h.change_transaction_id = txid_current()
           AND h.old_amount_toman IS NOT DISTINCT FROM v_old_amount
           AND h.new_amount_toman IS NOT DISTINCT FROM v_new_amount
           AND h.new_sale_unit = v_unit
           AND (v_actor IS NULL OR h.changed_by = v_actor)
    ) THEN
        RAISE EXCEPTION 'Current product price change requires a matching price-history row in the same transaction';
    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER khaji_v12_product_price_guard
BEFORE INSERT OR UPDATE OR DELETE ON public.product_prices
FOR EACH ROW
EXECUTE FUNCTION public.khaji_v12_product_price_guard();
--> statement-breakpoint

-- Deferred final-state check: a history row cannot commit unless the current
-- product unit and current-price row match its new snapshots. If a transaction
-- makes multiple sequential changes to one product, only its last history row
-- is the final-state assertion; each earlier row was checked against its own
-- pre-change state by the BEFORE INSERT guard.
CREATE OR REPLACE FUNCTION public.khaji_v12_price_history_final_state()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_current_unit text;
    v_current_amount bigint;
    v_has_price boolean;
BEGIN
    IF EXISTS (
        SELECT 1
          FROM public.price_history newer
         WHERE newer.product_id = NEW.product_id
           AND newer.change_transaction_id = NEW.change_transaction_id
           AND newer.id > NEW.id
    ) THEN
        RETURN NULL;
    END IF;

    SELECT p.sale_unit
      INTO v_current_unit
      FROM public.products p
     WHERE p.id = NEW.product_id;

    IF NOT FOUND OR v_current_unit IS DISTINCT FROM NEW.new_sale_unit THEN
        RAISE EXCEPTION 'Price history final sale unit does not match product';
    END IF;

    SELECT pp.amount_toman
      INTO v_current_amount
      FROM public.product_prices pp
     WHERE pp.product_id = NEW.product_id;

    v_has_price := FOUND;

    IF NEW.new_amount_toman IS NULL THEN
        IF v_has_price THEN
            RAISE EXCEPTION 'Price history records a cleared price but current price still exists';
        END IF;
    ELSIF NOT v_has_price OR v_current_amount IS DISTINCT FROM NEW.new_amount_toman THEN
        RAISE EXCEPTION 'Price history final amount does not match current product price';
    END IF;

    RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER khaji_v12_price_history_final_state
AFTER INSERT ON public.price_history
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION public.khaji_v12_price_history_final_state();
