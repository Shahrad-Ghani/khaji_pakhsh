-- Run only on a disposable runtime database. All fixture changes rolled back.
BEGIN;
DO $$ BEGIN IF current_database() !~ '^khaji_v12_runtime_[a-f0-9]{10}$' THEN RAISE EXCEPTION 'POC only'; END IF; END $$;
CREATE OR REPLACE FUNCTION pg_temp.harden_assert(ok boolean,label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %',label; END IF; END $$;
CREATE OR REPLACE FUNCTION pg_temp.harden_expect(q text,label text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE caught text;
BEGIN
 BEGIN EXECUTE q; EXCEPTION WHEN OTHERS THEN GET STACKED DIAGNOSTICS caught=RETURNED_SQLSTATE; END;
 IF caught IS DISTINCT FROM 'P0001' THEN RAISE EXCEPTION 'FAIL: % expected P0001, got %',label,coalesce(caught,'success'); END IF;
END $$;
DO $$
DECLARE a bigint; ci bigint; ca bigint; p bigint; b bigint; bad bigint; k text := 'hardening-'||txid_current();
BEGIN
 INSERT INTO public.admin_users(email,display_name) VALUES(k||'@example.invalid','Hardening actor') RETURNING id INTO a;
 INSERT INTO public.content_items(content_type,slug,canonical_path) VALUES('category',k,'/'||k) RETURNING id INTO ci;
 INSERT INTO public.categories(content_item_id,title) VALUES(ci,'Hardening category') RETURNING id INTO ca;
 INSERT INTO public.content_items(content_type,slug,canonical_path) VALUES('product',k||'-p','/_internal/products/'||k) RETURNING id INTO ci;
 INSERT INTO public.products(content_item_id,name,primary_category_id,sale_unit) VALUES(ci,'Hardening product',ca,'roll') RETURNING id INTO p;
 PERFORM pg_temp.harden_expect(format('INSERT INTO public.price_import_batches(created_by,status,validated_at,applied_at) VALUES(%s,%L,now(),now())',a,'applied'),'direct applied batch insert');
 PERFORM pg_temp.harden_expect(format('INSERT INTO public.price_import_batches(created_by,status,validated_at) VALUES(%s,%L,now())',a,'validated'),'direct validated batch insert');
 PERFORM pg_temp.harden_expect(format('INSERT INTO public.price_import_batches(created_by,validated_at) VALUES(%s,now())',a),'uploaded batch with validation timestamp');
 INSERT INTO public.price_import_batches(created_by,import_type,default_category_id,default_sale_unit) VALUES(a,'product_create',ca,'roll') RETURNING id INTO b;
 PERFORM pg_temp.harden_expect(format('INSERT INTO public.price_import_rows(batch_id,row_number,raw_product_name,product_id,validation_status) VALUES(%s,1,%L,%s,%L)',b,'fixture',p,'applied'),'direct applied row insert');
 INSERT INTO public.price_import_rows(batch_id,row_number,raw_product_name,validation_status) VALUES(b,1,'fixture','valid');
 PERFORM pg_temp.harden_expect(format('UPDATE public.price_import_rows SET product_id=%s,validation_status=%L WHERE batch_id=%s',p,'applied',b),'apply while uploaded');
 PERFORM pg_temp.harden_expect(format('UPDATE public.price_import_batches SET status=%L WHERE id=%s','validated',b),'validated without timestamp');
 UPDATE public.price_import_batches SET status='validated',total_rows=1,valid_rows=1,validated_at=now() WHERE id=b;
 -- A successful statement must still fail the deferred final-state check if the batch is not applied.
 BEGIN
  UPDATE public.price_import_rows SET product_id=p,validation_status='applied' WHERE batch_id=b;
  SET CONSTRAINTS khaji_v12_import_apply_final_state IMMEDIATE;
  RAISE EXCEPTION USING ERRCODE='XX000',MESSAGE='Partial batch apply was accepted';
 EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL;
 END;
 PERFORM pg_temp.harden_assert((SELECT validation_status='valid' FROM public.price_import_rows WHERE batch_id=b),'partial apply rolled back');
 UPDATE public.price_import_rows SET product_id=p,validation_status='applied' WHERE batch_id=b;
 PERFORM pg_temp.harden_expect(format('UPDATE public.price_import_batches SET status=%L WHERE id=%s','uploaded',b),'reopen after applied row');
 UPDATE public.price_import_batches SET status='applied',applied_at=now() WHERE id=b;
 PERFORM pg_temp.harden_expect(format('UPDATE public.price_import_rows SET validation_status=%L WHERE batch_id=%s','valid',b),'applied row immutable');
 INSERT INTO public.price_import_batches(created_by,import_type,default_category_id,default_sale_unit) VALUES(a,'product_create',ca,'roll') RETURNING id INTO bad;
 INSERT INTO public.price_import_rows(batch_id,row_number,raw_product_name,validation_status) VALUES(bad,1,'invalid fixture','invalid');
 UPDATE public.price_import_batches SET status='validated',total_rows=1,error_rows=1,validated_at=now() WHERE id=bad;
 PERFORM pg_temp.harden_expect(format('UPDATE public.price_import_rows SET product_id=%s,validation_status=%L WHERE batch_id=%s',p,'applied',bad),'invalid row cannot be applied');
 INSERT INTO public.price_history(product_id,new_amount_toman,old_sale_unit,new_sale_unit,change_source,changed_by) VALUES(p,100,'roll','roll','manual',a);
 INSERT INTO public.product_prices(product_id,amount_toman,updated_by) VALUES(p,100,a);
 -- An unrealized history event must not be hidden by a later event in the same transaction.
 BEGIN
  INSERT INTO public.price_history(product_id,old_amount_toman,new_amount_toman,old_sale_unit,new_sale_unit,change_source,changed_by) VALUES(p,100,200,'roll','roll','manual',a);
  INSERT INTO public.price_history(product_id,old_amount_toman,new_amount_toman,old_sale_unit,new_sale_unit,change_source,changed_by) VALUES(p,100,300,'roll','roll','manual',a);
  RAISE EXCEPTION USING ERRCODE='XX000',MESSAGE='Unrealized history event was accepted';
 EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL;
 END;
 PERFORM pg_temp.harden_assert((SELECT count(*)=1 FROM public.price_history WHERE product_id=p),'unrealized event rolled back');
 INSERT INTO public.price_history(product_id,old_amount_toman,new_amount_toman,old_sale_unit,new_sale_unit,change_source,changed_by) VALUES(p,100,200,'roll','roll','manual',a);
 UPDATE public.product_prices SET amount_toman=200,updated_by=a WHERE product_id=p;
 INSERT INTO public.price_history(product_id,old_amount_toman,new_amount_toman,old_sale_unit,new_sale_unit,change_source,changed_by) VALUES(p,200,100,'roll','roll','manual',a);
 UPDATE public.product_prices SET amount_toman=100,updated_by=a WHERE product_id=p;
 PERFORM pg_temp.harden_expect(format('UPDATE public.product_prices SET amount_toman=200,updated_by=%s WHERE product_id=%s',a,p),'old history event cannot be reused');
 PERFORM pg_temp.harden_expect(format('INSERT INTO public.price_history(product_id,old_amount_toman,new_amount_toman,old_sale_unit,new_sale_unit,change_source,changed_by,import_batch_id) VALUES(%s,100,100,%L,%L,%L,%s,%s)',p,'roll','meter','excel',a,b),'Excel unit change denied');
 PERFORM pg_temp.harden_assert((SELECT count(*)=3 FROM public.price_history WHERE product_id=p),'valid sequential events retained');
END $$;
SET CONSTRAINTS ALL IMMEDIATE;
ROLLBACK;
