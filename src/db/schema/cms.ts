
// Drizzle schema module. Table structure is based on Khaji Pakhsh DB V1.1.
import {
	pgTable,
	uniqueIndex,
	check,
	bigint,
	text,
	boolean,
	timestamp,
	unique,
	index,
	foreignKey,
	integer,
	smallint,
	primaryKey,
	jsonb
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { adminUsers } from "./admin";
import { contentItems } from "./content";
import { mediaAssets } from "./media";
import { categories, brands } from "./catalog";

export const pages = pgTable("pages", {
	contentItemId: bigint("content_item_id", { mode: "number" }).primaryKey().notNull(),
	contentType: text("content_type").default("page").notNull(),
	pageType: text("page_type").default("static").notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
}, (table) => [
	uniqueIndex("pages_one_home_ix")
		.using("btree", table.pageType.asc().nullsLast())
		.where(sql`(page_type = 'home'::text)`),

	foreignKey({
		columns: [table.contentItemId, table.contentType],
		foreignColumns: [contentItems.id, contentItems.contentType],
		name: "pages_content_item_id_content_type_fkey"
	}).onDelete("restrict"),

	check("pages_type_compat_ck", sql`(content_type='page' AND page_type IN ('home','static','landing','article','contact')) OR (content_type='category' AND page_type='category') OR (content_type='brand' AND page_type='brand')`),
]);

export const pageRevisions = pgTable("page_revisions", {
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({
		name: "page_revisions_id_seq",
		startWith: 1,
		increment: 1,
		minValue: 1,
		cache: 1
	}),
	pageContentItemId: bigint("page_content_item_id", { mode: "number" }).notNull(),
	revisionNumber: integer("revision_number").notNull(),
	slug: text("slug"),
	canonicalPath: text("canonical_path"),
	categoryId: bigint("category_id", { mode: "number" }),
	parentContentItemId: bigint("parent_content_item_id", { mode: "number" }),
	schemaVersion: smallint("schema_version").default(1).notNull(),
	lockVersion: integer("lock_version").default(1).notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
	title: text().notNull(),
	h1Override: text("h1_override"),
	blocks: jsonb().default([]).notNull(),
	seoTitle: text("seo_title"),
	metaDescription: text("meta_description"),
	canonicalUrlOverride: text("canonical_url_override"),
	robotsIndex: boolean("robots_index").default(false).notNull(),
	robotsFollow: boolean("robots_follow").default(true).notNull(),
	ogTitle: text("og_title"),
	ogDescription: text("og_description"),
	ogImageMediaId: bigint("og_image_media_id", { mode: "number" }),
	ogImageAltText: text("og_image_alt_text"),
	revisionStatus: text("revision_status").default("draft").notNull(),
	createdBy: bigint("created_by", { mode: "number" }).notNull(),
	reviewedBy: bigint("reviewed_by", { mode: "number" }),
	publishedBy: bigint("published_by", { mode: "number" }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
	publishedAt: timestamp("published_at", { withTimezone: true, mode: "string" }),
}, (table) => [
	index("page_rev_category_ix").on(table.categoryId),
	index("page_rev_parent_ix").on(table.parentContentItemId),
	foreignKey({ columns: [table.categoryId], foreignColumns: [categories.id], name: "page_revisions_category_id_fkey" }).onDelete("restrict"),
	foreignKey({ columns: [table.parentContentItemId], foreignColumns: [pages.contentItemId], name: "page_revisions_parent_content_item_id_fkey" }).onDelete("restrict"),
	check("page_rev_url_pair_ck", sql`(slug IS NULL)=(canonical_path IS NULL)`),
	check("page_rev_slug_ck", sql`slug IS NULL OR (length(btrim(slug))>0 AND slug=btrim(slug) AND slug !~ '[/?#[:space:]]')`),
	check("page_rev_path_ck", sql`canonical_path IS NULL OR (left(canonical_path,1)='/' AND canonical_path !~ '[?#[:space:]]' AND position('//' in canonical_path)=0)`),
	check("page_rev_published_url_ck", sql`revision_status <> 'published' OR canonical_path IS NOT NULL`),
	check("page_rev_parent_self_ck", sql`parent_content_item_id IS NULL OR parent_content_item_id<>page_content_item_id`),
	check("page_rev_versions_positive_ck", sql`schema_version>0 AND lock_version>0 AND revision_number>0`),
	uniqueIndex("page_one_published_revision_ix")
		.using("btree", table.pageContentItemId.asc().nullsLast())
		.where(sql`(revision_status = 'published'::text)`),

	index("page_revisions_history_ix")
		.using("btree", table.pageContentItemId.asc().nullsLast(), table.revisionNumber.desc().nullsFirst()),

	foreignKey({
		columns: [table.pageContentItemId],
		foreignColumns: [pages.contentItemId],
		name: "page_revisions_page_content_item_id_fkey"
	}).onDelete("restrict"),

	foreignKey({
		columns: [table.ogImageMediaId],
		foreignColumns: [mediaAssets.id],
		name: "page_revisions_og_image_media_id_fkey"
	}).onDelete("restrict"),

	foreignKey({
		columns: [table.createdBy],
		foreignColumns: [adminUsers.id],
		name: "page_revisions_created_by_fkey"
	}).onDelete("restrict"),

	foreignKey({
		columns: [table.reviewedBy],
		foreignColumns: [adminUsers.id],
		name: "page_revisions_reviewed_by_fkey"
	}).onDelete("restrict"),

	foreignKey({
		columns: [table.publishedBy],
		foreignColumns: [adminUsers.id],
		name: "page_revisions_published_by_fkey"
	}).onDelete("restrict"),

	unique("page_revisions_page_content_item_id_revision_number_key")
		.on(table.pageContentItemId, table.revisionNumber),

	check("page_revision_json_array_ck", sql`jsonb_typeof(blocks) = 'array'::text`),

	check("page_revision_status_ck", sql`revision_status = ANY (ARRAY['draft'::text, 'review'::text, 'published'::text, 'archived'::text])`),

	check("page_revision_published_date_ck", sql`(revision_status <> 'published'::text) OR (published_at IS NOT NULL)`),

	check("page_revision_canonical_ck", sql`(canonical_url_override IS NULL) OR (canonical_url_override ~* '^https://'::text)`),
]);

export const pageRevisionMedia = pgTable("page_revision_media", {
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({
		name: "page_revision_media_id_seq",
		startWith: 1,
		increment: 1,
		minValue: 1,
		cache: 1
	}),
	revisionId: bigint("revision_id", { mode: "number" }).notNull(),
	blockKey: text("block_key").notNull(),
	mediaId: bigint("media_id", { mode: "number" }).notNull(),
	altText: text("alt_text").default("").notNull(),
	isDecorative: boolean("is_decorative").default(false).notNull(),
	sortOrder: integer("sort_order").default(0).notNull(),
}, (table) => [
	uniqueIndex("page_revision_media_slot_uq").on(table.revisionId, table.blockKey, table.sortOrder),
	index("page_revision_media_revision_ix")
		.using("btree", table.revisionId.asc().nullsLast(), table.blockKey.asc().nullsLast(), table.sortOrder.asc().nullsLast()),

	foreignKey({
		columns: [table.revisionId],
		foreignColumns: [pageRevisions.id],
		name: "page_revision_media_revision_id_fkey"
	}).onDelete("restrict"),

	foreignKey({
		columns: [table.mediaId],
		foreignColumns: [mediaAssets.id],
		name: "page_revision_media_media_id_fkey"
	}).onDelete("restrict"),

	check("page_revision_media_block_key_ck", sql`length(btrim(block_key)) > 0`),

	check("page_revision_media_decorative_alt_ck", sql`(NOT is_decorative) OR (alt_text = ''::text)`),
]);

export const pageRevisionPriceTableFilters = pgTable("page_revision_price_table_filters", {
    revisionId: bigint("revision_id", { mode: "number" }).notNull(),
    blockKey: text("block_key").notNull(),
    categoryId: bigint("category_id", { mode: "number" }),
    brandId: bigint("brand_id", { mode: "number" }),
    includeDescendants: boolean("include_descendants").default(false).notNull(),
}, (table) => [
    primaryKey({ columns: [table.revisionId, table.blockKey], name: "page_revision_price_table_filters_pk" }),
    foreignKey({ columns: [table.revisionId], foreignColumns: [pageRevisions.id], name: "page_revision_price_table_filters_revision_id_fkey" }).onDelete("restrict"),
    foreignKey({ columns: [table.categoryId], foreignColumns: [categories.id], name: "page_revision_price_table_filters_category_id_fkey" }).onDelete("restrict"),
    foreignKey({ columns: [table.brandId], foreignColumns: [brands.id], name: "page_revision_price_table_filters_brand_id_fkey" }).onDelete("restrict"),
    index("page_price_filter_category_ix").on(table.categoryId),
    index("page_price_filter_brand_ix").on(table.brandId),
    check("page_price_filter_key_ck", sql`length(btrim(block_key))>0`),
    check("page_price_filter_descendants_ck", sql`category_id IS NOT NULL OR NOT include_descendants`),
]);

export const navigationMenus = pgTable("navigation_menus", {
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({
		name: "navigation_menus_id_seq",
		startWith: 1,
		increment: 1,
		minValue: 1,
		cache: 1
	}),
	code: text().notNull(),
	label: text().notNull(),
}, (table) => [
	unique("navigation_menus_code_key").on(table.code),
	check("nav_menu_code_ck", sql`code ~ '^[a-z][a-z0-9_]*$'::text`),
]);

export const navigationItems = pgTable("navigation_items", {
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({
		name: "navigation_items_id_seq",
		startWith: 1,
		increment: 1,
		minValue: 1,
		cache: 1
	}),
	menuId: bigint("menu_id", { mode: "number" }).notNull(),
	parentItemId: bigint("parent_item_id", { mode: "number" }),
	label: text().notNull(),
	targetContentItemId: bigint("target_content_item_id", { mode: "number" }),
	externalUrl: text("external_url"),
	targetAnchor: text("target_anchor"),
	sortOrder: integer("sort_order").default(0).notNull(),
	isVisible: boolean("is_visible").default(true).notNull(),
}, (table) => [
	index("nav_items_order_ix")
		.using("btree", table.menuId.asc().nullsLast(), table.parentItemId.asc().nullsLast(), table.sortOrder.asc().nullsLast()),

	foreignKey({
		columns: [table.menuId],
		foreignColumns: [navigationMenus.id],
		name: "navigation_items_menu_id_fkey"
	}).onDelete("restrict"),

	foreignKey({
		columns: [table.targetContentItemId],
		foreignColumns: [contentItems.id],
		name: "navigation_items_target_content_item_id_fkey"
	}).onDelete("restrict"),

	// Correct composite self-reference:
	// (menu_id, parent_item_id) -> (menu_id, id)
	foreignKey({
		columns: [table.menuId, table.parentItemId],
		foreignColumns: [table.menuId, table.id],
		name: "navigation_items_menu_id_parent_item_id_fkey"
	}).onDelete("restrict"),

	// Required referenced unique key:
	// UNIQUE (menu_id, id)
	unique("navigation_items_menu_id_id_key")
		.on(table.menuId, table.id),

	check("nav_anchor_internal_ck", sql`target_anchor IS NULL OR target_content_item_id IS NOT NULL`),
	check("nav_anchor_format_ck", sql`target_anchor IS NULL OR target_anchor ~ '^[A-Za-z][A-Za-z0-9_-]*$'`),
	check("nav_item_target_one_ck", sql`num_nonnulls(target_content_item_id, external_url) = 1`),

	check("nav_item_external_https_ck", sql`(external_url IS NULL) OR (external_url ~* '^https://'::text)`),

	check("nav_item_not_own_parent_ck", sql`(parent_item_id IS NULL) OR (parent_item_id <> id)`),

	check("nav_item_label_not_blank_ck", sql`length(btrim(label)) > 0`),
]);
