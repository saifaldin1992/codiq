-- Ideas study م-7: a hand-picked collection can also be a campaign page — its own page in the
-- store, linked from the storefront menu. Off by default: today's collections stay rails only.
ALTER TABLE store_collections ADD COLUMN show_in_menu BOOLEAN NOT NULL DEFAULT false;
