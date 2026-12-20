-- ق-334 (24-ب): a merchant connects his own domain — proved by a TXT record, pointed by a CNAME,
-- and given a certificate by Cloudflare for SaaS. stores.custom_domain is set only when the
-- hostname is ACTIVE, so a half-connected domain never answers for a store.
CREATE TABLE store_domains (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id         uuid        NOT NULL UNIQUE REFERENCES stores(id) ON DELETE CASCADE,
  hostname         text        NOT NULL UNIQUE
                               CHECK (hostname = lower(hostname) AND char_length(hostname) <= 253),
  -- the value the merchant puts in TXT _codiq-challenge.<hostname>
  token            text        NOT NULL,
  status           text        NOT NULL DEFAULT 'pending_dns'
                               CHECK (status IN ('pending_dns', 'pending_tls', 'active', 'failed')),
  cf_hostname_id   text,
  last_problem     text,
  last_checked_at  timestamptz,
  created_by       uuid        NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  verified_at      timestamptz,
  activated_at     timestamptz
);
CREATE INDEX store_domains_waiting_idx ON store_domains (last_checked_at NULLS FIRST)
  WHERE status IN ('pending_dns', 'pending_tls');
