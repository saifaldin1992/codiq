-- ideas study م-5: the trust strip a merchant picks for his storefront.
-- Keys only; the words live in the client catalog. The CHECK holds the list
-- the API validates against (shared/storefront/trust-badges.ts).
ALTER TABLE stores ADD COLUMN trust_badges TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE stores ADD CONSTRAINT stores_trust_badges_known
  CHECK (trust_badges <@ ARRAY['cod', 'returns', 'original', 'nationwide']::TEXT[]);
