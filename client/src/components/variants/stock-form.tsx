/**
 * The stock of one option. ق-479: it is saved with the number the merchant saw, so a sale made
 * since is never written over: he is told the new number and what he typed stays.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { VariantField } from "@/components/variants/variant-field";
import { t } from "@/i18n";
import { failureText } from "@/lib/dashboard-api";
import { requireWhole } from "@/lib/whole-number";

export type StockChange = {
  stockQuantity: number;
  expectedStockQuantity: number;
  reason: string;
};

type Props = {
  /** The number on the screen now. */
  seen: number;
  busy: boolean;
  /** Null once saved; otherwise why it was not. */
  onSave: (change: StockChange) => Promise<string | null>;
};

export function StockForm({ seen, busy, onSave }: Props) {
  const [quantity, setQuantity] = useState(String(seen));
  const [reason, setReason] = useState(() => t("variants.stockReasonText"));
  const [failure, setFailure] = useState<string | null>(null);
  async function save() {
    try {
      const stockQuantity = requireWhole(quantity, t("variants.stockNew"));
      setFailure(await onSave({ stockQuantity, expectedStockQuantity: seen, reason }));
    } catch (error) {
      setFailure(failureText(error));
    }
  }
  return (
    <div className="mt-3 grid gap-3 rounded-2xl bg-codiq-surface-sunken p-4 sm:grid-cols-[160px_1fr_auto]">
      <VariantField
        label={t("variants.stockNew")}
        type="number"
        min="0"
        value={quantity}
        onChange={(event) => setQuantity(event.target.value)}
      />
      <VariantField
        label={t("variants.stockReason")}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
      />
      <div className="self-end">
        <Button disabled={busy} type="button" size="sm" onClick={() => void save()}>
          {t("variants.stockSave")}
        </Button>
      </div>
      <Notice tone="danger" className="sm:col-span-3" testId="stock-form-failure">
        {failure}
      </Notice>
    </div>
  );
}
