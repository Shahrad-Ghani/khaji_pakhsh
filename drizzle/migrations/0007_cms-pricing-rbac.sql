-- V1.2 RBAC seed. 61 assignments; legacy endpoints remain disabled.
INSERT INTO public.permissions(code,label_fa) VALUES
 ('products.import','ورود گروهی کالا'),('prices.create_initial','ثبت قیمت اولیه کالا'),('pages.price_table.preview','پیش‌نمایش جدول قیمت')
ON CONFLICT(code) DO NOTHING;
--> statement-breakpoint
INSERT INTO public.role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM (VALUES
 ('catalog_manager','products.import'),('catalog_manager','prices.create_initial'),
 ('content_editor','pages.price_table.preview'),('super_admin','products.import'),
 ('super_admin','prices.create_initial'),('super_admin','pages.price_table.preview')
) v(role_code,permission_code) JOIN public.roles r ON r.code=v.role_code JOIN public.permissions p ON p.code=v.permission_code
ON CONFLICT(role_id,permission_id) DO NOTHING;
