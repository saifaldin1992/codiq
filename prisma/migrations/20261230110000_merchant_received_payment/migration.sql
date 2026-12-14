-- Ideas study ج-1, decision (3) of 2026-12-14: an order the merchant was already paid for, in
-- full or in part, records the AMOUNT he received and HOW. That money never passed through the
-- platform, so the courier collects only `total − received`, and the payout subtracts it.
--
-- It is a PAYOUT deduction, exactly as the redeemed loyalty points are (19-د), and not a
-- smaller subtotal: the merchant still made the sale, so the commission base does not move.
-- The completion's ledger entry carries it; a return or a manual reversal copies it, and the
-- settlement stores its sum. `settlements.net_payout_iqd` is regenerated with the new term
-- — the same formula as `netPayout` in merchant-wallet.service.ts. A settlement written
-- before this migration has received_by_merchant_iqd = 0, so its net is unchanged.

ALTER TABLE store_orders
  ADD COLUMN received_iqd    INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN received_method TEXT,
  ADD CONSTRAINT store_orders_received_amount CHECK (received_iqd >= 0 AND received_iqd <= total_iqd),
  ADD CONSTRAINT store_orders_received_method CHECK (
    (received_iqd = 0) = (received_method IS NULL)
    AND (received_method IS NULL
         OR received_method IN ('cash', 'zaincash', 'asiahawala', 'fib', 'qicard', 'bank_transfer'))
  );

ALTER TABLE store_orders DROP CONSTRAINT store_orders_payment_status_known;
ALTER TABLE store_orders
  ADD CONSTRAINT store_orders_payment_status_known
  CHECK (payment_status IN ('unpaid', 'awaiting_transfer', 'awaiting_payment', 'instalments', 'paid',
                            'refunded', 'partially_paid')) NOT VALID;

ALTER TABLE ledger_entries
  ADD COLUMN received_by_merchant_iqd INTEGER NOT NULL DEFAULT 0,
  ADD CONSTRAINT ledger_entries_received_nonnegative CHECK (received_by_merchant_iqd >= 0);

ALTER TABLE settlements
  ADD COLUMN received_by_merchant_iqd INTEGER NOT NULL DEFAULT 0;
ALTER TABLE settlements DROP COLUMN net_payout_iqd;
ALTER TABLE settlements
  ADD COLUMN net_payout_iqd INTEGER GENERATED ALWAYS AS
    (subtotal_iqd + delivery_fee_iqd - COALESCE(loyalty_discount_iqd, 0)
     - received_by_merchant_iqd - commission_iqd) STORED;

COMMENT ON COLUMN settlements.net_payout_iqd IS
  'The money transferred to the merchant for this period = subtotal + delivery − loyalty points − paid to the merchant directly (ج-1) − commission (same formula as merchantWallet.netPayout).';
