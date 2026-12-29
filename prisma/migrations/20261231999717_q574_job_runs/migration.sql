-- ق-574 — the scheduled jobs are called by Cloudflare's clock, and each runs once in its turn.
--
-- job_runs  one row per job: the turn it last took, and whether it finished. Two servers, or a
--           clock that calls twice, meet on this row and one of them runs.
--
-- rollback: the released code does not know the table.
SET lock_timeout = '5s';
CREATE TABLE job_runs (
  job         text PRIMARY KEY,
  slot        timestamptz(3) NOT NULL,
  started_at  timestamptz(3) NOT NULL,
  finished_at timestamptz(3)
);
