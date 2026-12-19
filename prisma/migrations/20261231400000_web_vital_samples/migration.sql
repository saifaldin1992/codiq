-- ق-327 — speed measured on real visitors' devices, kept in our own database with no consent
-- banner, which is only honest while a row cannot name anyone: the metric, its value, the kind
-- of page and the class of device. No address, no browser string, no path, no session, no
-- store — nothing to join back to a person. Swept after RETENTION_DAYS.webVitals.
CREATE TABLE web_vital_samples (
  id BIGSERIAL PRIMARY KEY,
  metric TEXT NOT NULL,
  value DOUBLE PRECISION NOT NULL,
  surface TEXT NOT NULL,
  device TEXT NOT NULL,
  recorded_at TIMESTAMPTZ(3) NOT NULL DEFAULT now(),
  CONSTRAINT web_vital_samples_metric_allowed
    CHECK (metric IN ('LCP', 'INP', 'CLS', 'FCP', 'TTFB')),
  CONSTRAINT web_vital_samples_value_range CHECK (value >= 0 AND value <= 120000),
  CONSTRAINT web_vital_samples_surface_allowed
    CHECK (surface IN ('market', 'storefront', 'merchant', 'platform', 'till', 'landing')),
  CONSTRAINT web_vital_samples_device_allowed CHECK (device IN ('mobile', 'desktop'))
);

CREATE INDEX web_vital_samples_recorded_at_idx ON web_vital_samples (recorded_at);
