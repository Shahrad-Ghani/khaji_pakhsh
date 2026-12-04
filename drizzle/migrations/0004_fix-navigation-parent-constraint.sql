-- Fix navigation parent-child foreign key column ordering.
-- Preserve existing navigation records.
-- Drop the dependent foreign key before its unique constraint.

ALTER TABLE public.navigation_items
DROP CONSTRAINT navigation_items_menu_id_parent_item_id_fkey;

--> statement-breakpoint

ALTER TABLE public.navigation_items
DROP CONSTRAINT navigation_items_menu_id_id_key;

--> statement-breakpoint

ALTER TABLE public.navigation_items
ADD CONSTRAINT navigation_items_menu_id_id_key
UNIQUE (menu_id, id);

--> statement-breakpoint

ALTER TABLE public.navigation_items
ADD CONSTRAINT navigation_items_menu_id_parent_item_id_fkey
FOREIGN KEY (menu_id, parent_item_id)
REFERENCES public.navigation_items (menu_id, id)
ON DELETE RESTRICT
ON UPDATE NO ACTION;-- Custom SQL migration file, put your code below! --