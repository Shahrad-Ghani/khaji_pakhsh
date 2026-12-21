-- Custom migration: ensure sequential same-transaction history events describe real transitions.
-- No schema column or RBAC changes. Existing committed history is not rewritten.
CREATE OR REPLACE FUNCTION public.khaji_v12_price_history_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_current_unit text;
    v_current_amount bigint;
    v_has_price boolean;
    v_previous public.price_history%ROWTYPE;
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

    SELECT h.* INTO v_previous
      FROM public.price_history h
     WHERE h.product_id=NEW.product_id AND h.change_transaction_id=txid_current()
     ORDER BY h.id DESC LIMIT 1;
    IF FOUND AND (v_previous.new_sale_unit IS DISTINCT FROM v_current_unit
                  OR v_previous.new_amount_toman IS DISTINCT FROM v_current_amount) THEN
        RAISE EXCEPTION 'Previous price history event must be materialized before another event';
    END IF;
    IF NEW.change_source='excel' AND NEW.old_sale_unit IS DISTINCT FROM NEW.new_sale_unit THEN
        RAISE EXCEPTION 'Excel pricing cannot change product sale unit';
    END IF;

    -- These values are DB-authored, not caller-controlled transaction markers.
    NEW.change_transaction_id := txid_current();
    NEW.changed_at := transaction_timestamp();
    RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.khaji_v12_product_sale_unit_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_current_amount bigint;
    v_has_price boolean;
    v_latest public.price_history%ROWTYPE;
BEGIN
    IF NEW.sale_unit IS NOT DISTINCT FROM OLD.sale_unit THEN
        RETURN NEW;
    END IF;

    SELECT pp.amount_toman
      INTO v_current_amount
      FROM public.product_prices pp
     WHERE pp.product_id = OLD.id
     FOR UPDATE;

    v_has_price := FOUND;
    SELECT h.* INTO v_latest
      FROM public.price_history h
     WHERE h.product_id=OLD.id AND h.change_transaction_id=txid_current()
     ORDER BY h.id DESC LIMIT 1;
    IF v_has_price OR FOUND THEN
        IF v_latest.id IS NULL
           OR v_latest.old_sale_unit IS DISTINCT FROM OLD.sale_unit
           OR v_latest.new_sale_unit IS DISTINCT FROM NEW.sale_unit
           OR v_latest.old_amount_toman IS DISTINCT FROM v_current_amount
           OR v_latest.new_amount_toman IS NULL THEN
            RAISE EXCEPTION 'Changing sale unit requires the latest matching atomic price-history event';
        END IF;
    END IF;

    RETURN NEW;
END
$$;
--> statement-breakpoint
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
    v_latest public.price_history%ROWTYPE;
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

    SELECT h.* INTO v_latest
      FROM public.price_history h
     WHERE h.product_id=v_product_id AND h.change_transaction_id=txid_current()
     ORDER BY h.id DESC LIMIT 1;
    IF v_latest.id IS NULL
       OR v_latest.old_amount_toman IS DISTINCT FROM v_old_amount
       OR v_latest.new_amount_toman IS DISTINCT FROM v_new_amount
       OR v_latest.new_sale_unit IS DISTINCT FROM v_unit
       OR (v_actor IS NOT NULL AND v_latest.changed_by IS DISTINCT FROM v_actor) THEN
        RAISE EXCEPTION 'Current product price change requires the latest matching price-history event';
    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END
$$;
