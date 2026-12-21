-- V1.2 structural migration: generated Drizzle DDL + reviewed preflight, backfill, and triggers.
-- Run via the guarded isolated Drizzle POC first.
DO $$ BEGIN
 IF (SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE') <> 34 THEN
   RAISE EXCEPTION 'Expected 34 baseline tables';
 END IF;
 IF EXISTS (SELECT 1 FROM public.page_revision_media GROUP BY revision_id,block_key,sort_order HAVING count(*)>1) THEN
   RAISE EXCEPTION 'Duplicate revision media slots: review before migration';
 END IF;
 IF EXISTS (SELECT 1 FROM public.price_import_batches WHERE status='validated') THEN
   RAISE EXCEPTION 'Legacy validated import batches require explicit revalidation before upgrade';
 END IF;
 IF EXISTS (SELECT 1 FROM public.content_items WHERE content_type='product' AND status='published') THEN
   RAISE EXCEPTION 'Legacy published product identities require explicit reconciliation';
 END IF;
END $$;
--> statement-breakpoint
CREATE TABLE "page_revision_price_table_filters" (
	"revision_id" bigint NOT NULL,
	"block_key" text NOT NULL,
	"category_id" bigint,
	"brand_id" bigint,
	"include_descendants" boolean DEFAULT false NOT NULL,
	CONSTRAINT "page_revision_price_table_filters_pk" PRIMARY KEY("revision_id","block_key"),
	CONSTRAINT "page_price_filter_key_ck" CHECK (length(btrim(block_key))>0),
	CONSTRAINT "page_price_filter_descendants_ck" CHECK (category_id IS NOT NULL OR NOT include_descendants)
);
--> statement-breakpoint
ALTER TABLE "pages" DROP CONSTRAINT "pages_content_type_check";--> statement-breakpoint
ALTER TABLE "pages" DROP CONSTRAINT "pages_type_ck";--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "is_active" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "navigation_items" ADD COLUMN "target_anchor" text;--> statement-breakpoint
ALTER TABLE "page_revisions" ADD COLUMN "slug" text;--> statement-breakpoint
ALTER TABLE "page_revisions" ADD COLUMN "canonical_path" text;--> statement-breakpoint
ALTER TABLE "page_revisions" ADD COLUMN "category_id" bigint;--> statement-breakpoint
ALTER TABLE "page_revisions" ADD COLUMN "parent_content_item_id" bigint;--> statement-breakpoint
ALTER TABLE "page_revisions" ADD COLUMN "schema_version" smallint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "page_revisions" ADD COLUMN "lock_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "page_revisions" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "price_import_batches" ADD COLUMN "import_type" text DEFAULT 'price_update' NOT NULL;--> statement-breakpoint
ALTER TABLE "price_import_batches" ADD COLUMN "default_category_id" bigint;--> statement-breakpoint
ALTER TABLE "price_import_batches" ADD COLUMN "default_brand_id" bigint;--> statement-breakpoint
ALTER TABLE "price_import_batches" ADD COLUMN "default_sale_unit" text;--> statement-breakpoint
ALTER TABLE "price_import_rows" ADD COLUMN "raw_product_name" text;--> statement-breakpoint
ALTER TABLE "price_import_rows" ADD COLUMN "raw_sale_unit" text;--> statement-breakpoint
ALTER TABLE "price_import_rows" ADD COLUMN "current_amount_snapshot_toman" bigint;--> statement-breakpoint
ALTER TABLE "price_import_rows" ADD COLUMN "current_price_history_id" bigint;--> statement-breakpoint
ALTER TABLE "price_import_rows" ADD COLUMN "current_sale_unit_snapshot" text;--> statement-breakpoint
ALTER TABLE "page_revision_price_table_filters" ADD CONSTRAINT "page_revision_price_table_filters_revision_id_fkey" FOREIGN KEY ("revision_id") REFERENCES "public"."page_revisions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_revision_price_table_filters" ADD CONSTRAINT "page_revision_price_table_filters_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_revision_price_table_filters" ADD CONSTRAINT "page_revision_price_table_filters_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "page_price_filter_category_ix" ON "page_revision_price_table_filters" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "page_price_filter_brand_ix" ON "page_revision_price_table_filters" USING btree ("brand_id");--> statement-breakpoint
ALTER TABLE "page_revisions" ADD CONSTRAINT "page_revisions_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_revisions" ADD CONSTRAINT "page_revisions_parent_content_item_id_fkey" FOREIGN KEY ("parent_content_item_id") REFERENCES "public"."pages"("content_item_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_import_batches" ADD CONSTRAINT "price_import_batches_default_category_id_fkey" FOREIGN KEY ("default_category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_import_batches" ADD CONSTRAINT "price_import_batches_default_brand_id_fkey" FOREIGN KEY ("default_brand_id") REFERENCES "public"."brands"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_import_rows" ADD CONSTRAINT "price_import_rows_current_price_history_id_fkey" FOREIGN KEY ("current_price_history_id") REFERENCES "public"."price_history"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "products_active_primary_category_ix" ON "products" USING btree ("primary_category_id") WHERE is_active;--> statement-breakpoint
CREATE INDEX "products_active_brand_ix" ON "products" USING btree ("brand_id") WHERE is_active;--> statement-breakpoint
CREATE UNIQUE INDEX "page_revision_media_slot_uq" ON "page_revision_media" USING btree ("revision_id","block_key","sort_order");--> statement-breakpoint
CREATE INDEX "page_rev_category_ix" ON "page_revisions" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "page_rev_parent_ix" ON "page_revisions" USING btree ("parent_content_item_id");--> statement-breakpoint
CREATE INDEX "price_batch_category_ix" ON "price_import_batches" USING btree ("default_category_id");--> statement-breakpoint
CREATE INDEX "price_batch_brand_ix" ON "price_import_batches" USING btree ("default_brand_id");--> statement-breakpoint
CREATE INDEX "price_import_rows_history_snapshot_ix" ON "price_import_rows" USING btree ("current_price_history_id");--> statement-breakpoint
ALTER TABLE "content_items" ADD CONSTRAINT "content_items_product_private_ck" CHECK (content_type <> 'product' OR status <> 'published');--> statement-breakpoint
ALTER TABLE "navigation_items" ADD CONSTRAINT "nav_anchor_internal_ck" CHECK (target_anchor IS NULL OR target_content_item_id IS NOT NULL);--> statement-breakpoint
ALTER TABLE "navigation_items" ADD CONSTRAINT "nav_anchor_format_ck" CHECK (target_anchor IS NULL OR target_anchor ~ '^[A-Za-z][A-Za-z0-9_-]*$');--> statement-breakpoint
ALTER TABLE "page_revisions" ADD CONSTRAINT "page_rev_url_pair_ck" CHECK ((slug IS NULL)=(canonical_path IS NULL));--> statement-breakpoint
ALTER TABLE "page_revisions" ADD CONSTRAINT "page_rev_slug_ck" CHECK (slug IS NULL OR (length(btrim(slug))>0 AND slug=btrim(slug) AND slug !~ '[/?#[:space:]]'));--> statement-breakpoint
ALTER TABLE "page_revisions" ADD CONSTRAINT "page_rev_path_ck" CHECK (canonical_path IS NULL OR (left(canonical_path,1)='/' AND canonical_path !~ '[?#[:space:]]' AND position('//' in canonical_path)=0));--> statement-breakpoint
-- Only current published revisions have a known URL. Historical versions remain unknown.
UPDATE public.page_revisions r SET slug=c.slug, canonical_path=c.canonical_path, updated_at=COALESCE(r.published_at,r.created_at)
FROM public.content_items c WHERE c.id=r.page_content_item_id AND r.revision_status='published';
--> statement-breakpoint
ALTER TABLE "page_revisions" ADD CONSTRAINT "page_rev_published_url_ck" CHECK (revision_status <> 'published' OR canonical_path IS NOT NULL);--> statement-breakpoint
ALTER TABLE "page_revisions" ADD CONSTRAINT "page_rev_parent_self_ck" CHECK (parent_content_item_id IS NULL OR parent_content_item_id<>page_content_item_id);--> statement-breakpoint
ALTER TABLE "page_revisions" ADD CONSTRAINT "page_rev_versions_positive_ck" CHECK (schema_version>0 AND lock_version>0 AND revision_number>0);--> statement-breakpoint
ALTER TABLE "pages" ADD CONSTRAINT "pages_type_compat_ck" CHECK ((content_type='page' AND page_type IN ('home','static','landing','article','contact')) OR (content_type='category' AND page_type='category') OR (content_type='brand' AND page_type='brand'));--> statement-breakpoint
ALTER TABLE "price_import_batches" ADD CONSTRAINT "price_batch_type_ck" CHECK (import_type IN ('price_update','product_create'));--> statement-breakpoint
ALTER TABLE "price_import_batches" ADD CONSTRAINT "price_batch_defaults_ck" CHECK ((import_type='price_update' AND default_category_id IS NULL AND default_brand_id IS NULL AND default_sale_unit IS NULL) OR (import_type='product_create' AND default_category_id IS NOT NULL));--> statement-breakpoint
ALTER TABLE "price_import_batches" ADD CONSTRAINT "price_batch_unit_ck" CHECK (default_sale_unit IS NULL OR (default_sale_unit=btrim(default_sale_unit) AND default_sale_unit ~ '[^[:space:]]'));--> statement-breakpoint
ALTER TABLE "price_import_rows" ADD CONSTRAINT "price_row_unit_ck" CHECK (raw_sale_unit IS NULL OR (raw_sale_unit=btrim(raw_sale_unit) AND raw_sale_unit ~ '[^[:space:]]'));--> statement-breakpoint
ALTER TABLE "price_import_rows" ADD CONSTRAINT "price_row_current_amount_ck" CHECK (current_amount_snapshot_toman IS NULL OR current_amount_snapshot_toman>0);--> statement-breakpoint
ALTER TABLE "price_import_rows" ADD CONSTRAINT "price_row_snapshot_unit_ck" CHECK (current_sale_unit_snapshot IS NULL OR (current_sale_unit_snapshot=btrim(current_sale_unit_snapshot) AND current_sale_unit_snapshot ~ '[^[:space:]]'));
--> statement-breakpoint
-- Prevent rewriting published or archived content. Archive transition alone is permitted.
CREATE FUNCTION public.khaji_v12_revision_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.revision_status NOT IN ('draft','review') THEN RAISE EXCEPTION 'Create revision as draft/review'; END IF;
  RETURN NEW;
 END IF;
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Revision deletion forbidden'; END IF;
 IF OLD.revision_status='archived' THEN RAISE EXCEPTION 'Archived revision immutable'; END IF;
 IF OLD.revision_status='published' THEN
  IF NEW.revision_status <> 'archived' OR (to_jsonb(NEW)-'revision_status'-'updated_at') IS DISTINCT FROM (to_jsonb(OLD)-'revision_status'-'updated_at') THEN
    RAISE EXCEPTION 'Published revision immutable except archive';
  END IF;
 ELSIF NEW.revision_status='archived' THEN
  RAISE EXCEPTION 'Archive requires published revision';
 END IF;
 NEW.updated_at=now();
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER khaji_v12_revision_guard BEFORE INSERT OR UPDATE OR DELETE ON public.page_revisions FOR EACH ROW EXECUTE FUNCTION public.khaji_v12_revision_guard();
--> statement-breakpoint

-- Child edits lock the parent row, serializing with publication. No moving between revisions.
CREATE FUNCTION public.khaji_v12_revision_child_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE rid bigint; st text;
BEGIN
 IF TG_OP='DELETE' THEN rid=OLD.revision_id; ELSE rid=NEW.revision_id; END IF;
 IF TG_OP='UPDATE' AND NEW.revision_id IS DISTINCT FROM OLD.revision_id THEN RAISE EXCEPTION 'Revision child cannot move'; END IF;
 SELECT revision_status INTO st FROM public.page_revisions WHERE id=rid FOR UPDATE;
 IF st IS NULL OR st NOT IN ('draft','review') THEN RAISE EXCEPTION 'Only draft/review children editable'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER khaji_v12_media_guard BEFORE INSERT OR UPDATE OR DELETE ON public.page_revision_media FOR EACH ROW EXECUTE FUNCTION public.khaji_v12_revision_child_guard();
--> statement-breakpoint
CREATE TRIGGER khaji_v12_filter_guard BEFORE INSERT OR UPDATE OR DELETE ON public.page_revision_price_table_filters FOR EACH ROW EXECUTE FUNCTION public.khaji_v12_revision_child_guard();
--> statement-breakpoint

-- Staging safeguards. A validated batch can be explicitly reopened to uploaded for revalidation.
CREATE FUNCTION public.khaji_v12_batch_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.status='applied' THEN RAISE EXCEPTION 'Applied batch immutable'; END IF;
 IF NEW.import_type IS DISTINCT FROM OLD.import_type THEN RAISE EXCEPTION 'Batch type immutable'; END IF;
 IF OLD.status='validated' AND NEW.status <> 'uploaded' AND
    ROW(NEW.default_category_id,NEW.default_brand_id,NEW.default_sale_unit,NEW.source_file_media_id) IS DISTINCT FROM ROW(OLD.default_category_id,OLD.default_brand_id,OLD.default_sale_unit,OLD.source_file_media_id) THEN
   RAISE EXCEPTION 'Revalidate changed batch defaults';
 END IF;
 IF NEW.status='applied' AND (OLD.status<>'validated' OR NEW.total_rows<1 OR NEW.error_rows<>0 OR NEW.total_rows<>NEW.valid_rows OR NEW.applied_at IS NULL OR (SELECT count(*) FROM public.price_import_rows WHERE batch_id=OLD.id)<>NEW.total_rows OR EXISTS(SELECT 1 FROM public.price_import_rows WHERE batch_id=OLD.id AND validation_status<>'applied')) THEN RAISE EXCEPTION 'Batch not ready for apply'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER khaji_v12_batch_guard BEFORE UPDATE ON public.price_import_batches FOR EACH ROW EXECUTE FUNCTION public.khaji_v12_batch_guard();
--> statement-breakpoint

CREATE FUNCTION public.khaji_v12_import_row_guard() RETURNS trigger LANGUAGE plpgsql AS $$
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
CREATE TRIGGER khaji_v12_import_row_guard BEFORE INSERT OR UPDATE OR DELETE ON public.price_import_rows FOR EACH ROW EXECUTE FUNCTION public.khaji_v12_import_row_guard();
--> statement-breakpoint
-- Guard hierarchy cycles. Advisory locks serialize changes to each graph; test concurrent updates separately.
CREATE FUNCTION public.khaji_v12_category_cycle_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.parent_id IS NULL THEN RETURN NEW; END IF;
 PERFORM pg_advisory_xact_lock(20261210,1201);
 IF EXISTS(WITH RECURSIVE ancestors(id) AS (SELECT NEW.parent_id UNION SELECT c.parent_id FROM public.categories c JOIN ancestors a ON c.id=a.id WHERE c.parent_id IS NOT NULL) SELECT 1 FROM ancestors WHERE id=NEW.id) THEN
  RAISE EXCEPTION 'Category hierarchy cycle'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER khaji_v12_category_cycle BEFORE INSERT OR UPDATE OF parent_id ON public.categories FOR EACH ROW EXECUTE FUNCTION public.khaji_v12_category_cycle_guard();
--> statement-breakpoint
CREATE FUNCTION public.khaji_v12_nav_cycle_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.parent_item_id IS NULL THEN RETURN NEW; END IF;
 PERFORM pg_advisory_xact_lock(20261210,1202);
 IF EXISTS(WITH RECURSIVE ancestors(id) AS (SELECT NEW.parent_item_id UNION SELECT n.parent_item_id FROM public.navigation_items n JOIN ancestors a ON n.id=a.id WHERE n.menu_id=NEW.menu_id AND n.parent_item_id IS NOT NULL) SELECT 1 FROM ancestors WHERE id=NEW.id) THEN RAISE EXCEPTION 'Navigation hierarchy cycle'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER khaji_v12_nav_cycle BEFORE INSERT OR UPDATE OF parent_item_id,menu_id ON public.navigation_items FOR EACH ROW EXECUTE FUNCTION public.khaji_v12_nav_cycle_guard();
--> statement-breakpoint

-- Publish gate: one config for every price_table block, no orphan config.
-- Contract: all editable or fixed slots use a stable string id; price_table type is explicit.
CREATE FUNCTION public.khaji_v12_publish_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.revision_status<>'published' OR OLD.revision_status='published' THEN RETURN NEW; END IF;
 PERFORM pg_advisory_xact_lock(20261210,1203);
 IF NEW.parent_content_item_id IS NOT NULL AND EXISTS (
  WITH RECURSIVE ancestors(id) AS (SELECT NEW.parent_content_item_id UNION SELECT r.parent_content_item_id FROM public.page_revisions r JOIN ancestors a ON r.page_content_item_id=a.id WHERE r.revision_status='published' AND r.parent_content_item_id IS NOT NULL)
  SELECT 1 FROM ancestors WHERE id=NEW.page_content_item_id) THEN RAISE EXCEPTION 'Page parent cycle'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(NEW.blocks) x WHERE x->>'type'='price_table' AND (coalesce(btrim(x->>'id'),'')='' OR NOT EXISTS(SELECT 1 FROM public.page_revision_price_table_filters f WHERE f.revision_id=NEW.id AND f.block_key=x->>'id'))) OR
    EXISTS (SELECT 1 FROM public.page_revision_price_table_filters f WHERE f.revision_id=NEW.id AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.blocks) x WHERE x->>'type'='price_table' AND x->>'id'=f.block_key)) OR
    EXISTS (SELECT 1 FROM jsonb_array_elements(NEW.blocks) x WHERE x->>'type'='price_table' GROUP BY x->>'id' HAVING count(*)>1) THEN RAISE EXCEPTION 'Price table block/config mismatch'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER khaji_v12_publish_guard BEFORE UPDATE OF revision_status ON public.page_revisions FOR EACH ROW EXECUTE FUNCTION public.khaji_v12_publish_guard();
-- Exact Rich Text/slot validation, media placement, stale price and role enforcement remain service-level gates pending implementation and concurrency tests.
