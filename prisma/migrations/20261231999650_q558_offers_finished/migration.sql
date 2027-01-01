-- ق-558 — an offer a stopped server left half sent is finished by the next one: who was told of
-- which offer, and whether an hour of deals has been told to everyone.
--
-- rollback: the released code writes neither column; both may be empty.
SET lock_timeout = '5s';

ALTER TABLE "shopper_marketing_pushes" ADD COLUMN "offer_id" UUID;
CREATE UNIQUE INDEX "shopper_marketing_pushes_offer_uq"
    ON "shopper_marketing_pushes" ("shopper_id", "offer_id");

ALTER TABLE "market_deal_slots" ADD COLUMN "push_finished_at" TIMESTAMPTZ(6);
UPDATE "market_deal_slots" SET "push_finished_at" = "push_announced_at"
 WHERE "push_announced_at" IS NOT NULL;
