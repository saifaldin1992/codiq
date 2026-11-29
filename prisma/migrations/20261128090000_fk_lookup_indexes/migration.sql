-- Review batch 11: an index for every foreign key that points at a table the app HARD-deletes
-- from (the trash purge: products, categories; images; the retention job: notification rows).
--
-- Postgres indexes the referenced side of a key, never the referencing side. Deleting a parent
-- makes it look the children up by the key's columns — to cascade, null or refuse — and with
-- no index starting with them that is a full scan of the child, once per deleted row. Measured
-- on inventory_movements with 300,000 rows: 2.3 ms per deleted product, 0.04 ms with the index,
-- and the first grows with the table. The purge deletes products in batches, and each touches
-- all of the tables below.
--
-- Plain CREATE INDEX, not CONCURRENTLY, by the house rule (docs/PERF_KEYSET_INDEXES.md §5): each
-- build takes a write lock on its table while it runs, and these are short (a btree on one or two
-- uuid columns: 0.13–0.15 s per 300,000 rows here); eleven one-statement folders, each able to fail
-- into P3018 and block every migration after it, is the worse trade. When one of these tables is
-- large enough for its build to matter, that index moves to a folder of its own, CONCURRENTLY.
--
-- Guarded by phase1-backend/tests/fk-index.integration.mjs.

CREATE INDEX IF NOT EXISTS cart_items_store_product_idx ON cart_items (store_id, product_id);
CREATE INDEX IF NOT EXISTS inventory_movements_product_idx ON inventory_movements (product_id);
CREATE INDEX IF NOT EXISTS inventory_reservations_store_product_idx ON inventory_reservations (store_id, product_id);
CREATE INDEX IF NOT EXISTS market_deals_store_product_idx ON market_deals (store_id, product_id);
CREATE INDEX IF NOT EXISTS market_reels_store_product_idx ON market_reels (store_id, product_id);
CREATE INDEX IF NOT EXISTS notification_complaints_outbox_idx ON notification_complaints (outbox_id);
CREATE INDEX IF NOT EXISTS notification_outbox_product_idx ON notification_outbox (product_id);
CREATE INDEX IF NOT EXISTS product_image_embeddings_image_idx ON product_image_embeddings (image_id);
CREATE INDEX IF NOT EXISTS product_images_product_idx ON product_images (product_id);
CREATE INDEX IF NOT EXISTS products_category_idx ON products (category_id);
CREATE INDEX IF NOT EXISTS wishlist_items_store_product_idx ON wishlist_items (store_id, product_id);
