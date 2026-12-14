-- Ideas study ع-13: the merchants' words on the platform's landing page. The owner writes them in
-- from what real merchants said, and only the published ones show; with none published the
-- section is not on the page at all. Twelve at most: a landing page, not an archive.
CREATE TABLE platform_testimonials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_name text NOT NULL,
  store_name text NOT NULL,
  quote text NOT NULL,
  is_published boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT platform_testimonials_author_shape CHECK (char_length(btrim(author_name)) BETWEEN 1 AND 60),
  CONSTRAINT platform_testimonials_store_shape CHECK (char_length(btrim(store_name)) BETWEEN 1 AND 60),
  CONSTRAINT platform_testimonials_quote_shape CHECK (char_length(btrim(quote)) BETWEEN 10 AND 400),
  CONSTRAINT platform_testimonials_sort_range CHECK (sort_order BETWEEN 0 AND 999)
);
CREATE INDEX platform_testimonials_published_idx
  ON platform_testimonials (sort_order, created_at) WHERE is_published;
