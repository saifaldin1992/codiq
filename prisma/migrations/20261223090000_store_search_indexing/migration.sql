-- ق-286: whether search engines may index a store is the merchant's switch, and a
-- NEW store starts hidden (owner's decision). Stores that exist before this
-- migration keep what they had: indexable. Hiding a live shop from Google behind
-- its merchant's back would be a change he never asked for.

BEGIN;

ALTER TABLE stores ADD COLUMN search_indexing_enabled BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE stores ALTER COLUMN search_indexing_enabled SET DEFAULT FALSE;

COMMIT;
