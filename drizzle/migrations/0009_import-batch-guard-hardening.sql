-- Custom migration: import batch and row lifecycle integrity. No historical migration is changed.
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM public.price_import_rows r JOIN public.price_import_batches b ON b.id=r.batch_id WHERE r.validation_status='applied' AND b.status<>'applied') THEN
  RAISE EXCEPTION 'Existing applied row in non-applied batch: reconcile before migration';
 END IF;
 IF EXISTS (SELECT 1 FROM public.price_import_batches b WHERE (b.status='validated' AND b.validated_at IS NULL) OR (b.status<>'applied' AND b.applied_at IS NOT NULL) OR (b.status='applied' AND (b.applied_at IS NULL OR b.validated_at IS NULL OR b.total_rows<1 OR b.error_rows<>0 OR b.valid_rows<>b.total_rows OR (SELECT count(*) FROM public.price_import_rows r WHERE r.batch_id=b.id)<>b.total_rows OR EXISTS (SELECT 1 FROM public.price_import_rows r WHERE r.batch_id=b.id AND r.validation_status<>'applied')))) THEN
  RAISE EXCEPTION 'Existing import batch state requires reconciliation before migration';
 END IF;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.khaji_v12_batch_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.status <> 'uploaded' OR NEW.validated_at IS NOT NULL OR NEW.applied_at IS NOT NULL THEN
   RAISE EXCEPTION 'New import batch must be uploaded without validation or apply timestamps';
  END IF;
  RETURN NEW;
 END IF;
 IF OLD.status='applied' THEN RAISE EXCEPTION 'Applied batch immutable'; END IF;
 IF NEW.import_type IS DISTINCT FROM OLD.import_type THEN RAISE EXCEPTION 'Batch type immutable'; END IF;
 IF OLD.status='validated' AND NEW.status <> 'uploaded' AND
    ROW(NEW.default_category_id,NEW.default_brand_id,NEW.default_sale_unit,NEW.source_file_media_id) IS DISTINCT FROM ROW(OLD.default_category_id,OLD.default_brand_id,OLD.default_sale_unit,OLD.source_file_media_id) THEN
   RAISE EXCEPTION 'Revalidate changed batch defaults';
 END IF;
 IF NEW.status <> 'applied' AND NEW.applied_at IS NOT NULL THEN RAISE EXCEPTION 'Only applied batches may have applied_at'; END IF;
 IF NEW.status='validated' AND NEW.validated_at IS NULL THEN RAISE EXCEPTION 'Validated batch requires validated_at'; END IF;
 IF NEW.status <> 'applied' AND EXISTS(SELECT 1 FROM public.price_import_rows WHERE batch_id=OLD.id AND validation_status='applied') THEN RAISE EXCEPTION 'Cannot reopen or change a batch after rows have been applied'; END IF;
 IF NEW.status='applied' AND (OLD.status<>'validated' OR OLD.validated_at IS NULL OR NEW.validated_at IS DISTINCT FROM OLD.validated_at OR NEW.total_rows<1 OR NEW.error_rows<>0 OR NEW.total_rows<>NEW.valid_rows OR NEW.applied_at IS NULL OR (SELECT count(*) FROM public.price_import_rows WHERE batch_id=OLD.id)<>NEW.total_rows OR EXISTS(SELECT 1 FROM public.price_import_rows WHERE batch_id=OLD.id AND validation_status<>'applied')) THEN RAISE EXCEPTION 'Batch not ready for apply'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER khaji_v12_batch_guard ON public.price_import_batches;
--> statement-breakpoint
CREATE TRIGGER khaji_v12_batch_guard BEFORE INSERT OR UPDATE ON public.price_import_batches FOR EACH ROW EXECUTE FUNCTION public.khaji_v12_batch_guard();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.khaji_v12_import_row_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE b public.price_import_batches%ROWTYPE; bid bigint;
BEGIN
 IF TG_OP='DELETE' THEN bid=OLD.batch_id; ELSE bid=NEW.batch_id; END IF;
 IF TG_OP='UPDATE' AND NEW.batch_id<>OLD.batch_id THEN RAISE EXCEPTION 'Cannot move import row'; END IF;
 SELECT * INTO b FROM public.price_import_batches WHERE id=bid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Batch missing'; END IF;
 IF b.status='applied' THEN RAISE EXCEPTION 'Applied rows immutable'; END IF;
 IF TG_OP='DELETE' THEN
  IF b.status='validated' THEN RAISE EXCEPTION 'Reopen batch before deleting rows'; END IF;
  RETURN OLD;
 END IF;
 IF NEW.validation_status='applied' THEN
  IF TG_OP <> 'UPDATE' OR b.status <> 'validated' THEN RAISE EXCEPTION 'Row apply requires an existing row in a validated batch'; END IF;
  IF OLD.validation_status <> 'valid' THEN RAISE EXCEPTION 'Only a valid import row can be applied'; END IF;
 END IF;
 IF b.status='validated' THEN
  IF TG_OP='INSERT' THEN RAISE EXCEPTION 'Reopen batch before inserting rows'; END IF;
  IF NEW.validation_status <> 'applied' OR (to_jsonb(NEW)-'validation_status'-'product_id') IS DISTINCT FROM (to_jsonb(OLD)-'validation_status'-'product_id') OR (b.import_type='price_update' AND NEW.product_id IS DISTINCT FROM OLD.product_id) THEN RAISE EXCEPTION 'Validated rows immutable except apply result'; END IF;
 END IF;
 IF b.import_type='price_update' AND (NEW.raw_sale_unit IS NOT NULL OR NEW.raw_product_name IS NOT NULL) THEN RAISE EXCEPTION 'Create fields forbidden in price update'; END IF;
 IF b.import_type='product_create' AND (NEW.current_amount_snapshot_toman IS NOT NULL OR NEW.current_price_history_id IS NOT NULL OR NEW.current_sale_unit_snapshot IS NOT NULL) THEN RAISE EXCEPTION 'Update snapshot forbidden in create'; END IF;
 IF NEW.validation_status IN ('valid','applied') THEN
  IF b.import_type='product_create' AND (NEW.raw_product_name IS NULL OR btrim(NEW.raw_product_name)='' OR COALESCE(NEW.raw_sale_unit,b.default_sale_unit) IS NULL) THEN RAISE EXCEPTION 'Product name and effective unit required'; END IF;
  IF b.import_type='price_update' AND (btrim(NEW.raw_product_code)='' OR NEW.product_id IS NULL OR NEW.proposed_amount_toman IS NULL OR NEW.current_sale_unit_snapshot IS NULL) THEN RAISE EXCEPTION 'Resolved code, amount and snapshot unit required'; END IF;
  IF b.import_type='price_update' AND NEW.current_price_history_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.price_history h WHERE h.id=NEW.current_price_history_id AND h.product_id=NEW.product_id) THEN RAISE EXCEPTION 'Snapshot history must belong to product'; END IF;
  IF NEW.validation_status='applied' AND NEW.product_id IS NULL THEN RAISE EXCEPTION 'Applied row needs product'; END IF;
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE FUNCTION public.khaji_v12_import_apply_final_state() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.price_import_batches WHERE id=NEW.batch_id AND status='applied') THEN
  RAISE EXCEPTION 'Applied import row requires an applied batch at transaction end';
 END IF;
 RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER khaji_v12_import_apply_final_state
AFTER INSERT OR UPDATE ON public.price_import_rows
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
WHEN (NEW.validation_status='applied')
EXECUTE FUNCTION public.khaji_v12_import_apply_final_state();
