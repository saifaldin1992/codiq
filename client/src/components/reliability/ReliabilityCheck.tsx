/**
 * ق-365 — look a typed phone up: a button, never on every keystroke, because each lookup is
 * written down and spends one of the store's lookups for the day.
 */
import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { numberFormat } from "@/lib/locale";
import { lookUpPhone, type ReliabilityLookup } from "@/lib/customer-reliability";
import { Notice } from "@/components/ui/notice";
import { ReliabilityCard } from "./ReliabilityCard";

export function ReliabilityCheck({
  storeSlug,
  phone,
  source,
  label,
  dailyLimit,
}: {
  storeSlug: string;
  phone: string;
  source: "lookup" | "manual_order";
  label: string;
  dailyLimit?: number;
}) {
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<ReliabilityLookup | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  async function check() {
    setBusy(true);
    setFailure(null);
    try {
      setAnswer(await lookUpPhone(storeSlug, phone.trim(), source));
    } catch (error) {
      setAnswer(null);
      setFailure(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant="outline"
        data-testid="reliability-check"
        disabled={busy || phone.trim().length < 6}
        onClick={() => void check()}
        className="rounded-xl"
      >
        {busy ? <LoaderCircle className="ml-1 h-4 w-4 animate-spin" aria-hidden /> : null}
        {label}
      </Button>
      {failure ? (
        <Notice tone="danger" size="sm" testId="reliability-error">{failure}</Notice>
      ) : null}
      {answer ? (
        <>
          <ReliabilityCard record={answer.record} />
          {dailyLimit ? (
            <p data-testid="reliability-remaining" className="text-xs text-codiq-text-muted">
              {t("reliability.remaining", {
                left: numberFormat.format(answer.remainingToday),
                limit: numberFormat.format(dailyLimit),
              })}
            </p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
