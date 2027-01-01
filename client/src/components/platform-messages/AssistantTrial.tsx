/**
 * «المساعد الذكيّ» — the model assistant's trial (ر-د, `messages.moderate`): is it on, for what
 * share of conversations, what it cost, and how shoppers rated the conversations it took part in
 * beside the rest. Read-only: the switch is the server's key and share, set by whoever deploys.
 */
import { useEffect, useState } from "react";
import { dashboardApi as call } from "@/lib/dashboard-api";
import { Notice } from "@/components/ui/notice";
import { LOCALE } from "@/lib/locale";

type Side = { count: number; averageScore: number | null; resolvedRate: number | null };
type Usage = {
  enabled: boolean;
  share: number;
  model: string;
  days: number;
  calls: number;
  routed: number;
  unclear: number;
  rejected: number;
  failed: number;
  inputTokens: number;
  outputTokens: number;
  averageLatencyMs: number | null;
  estimatedUsd: number | null;
  ratings: { trial: Side; rest: Side };
};
const box = "rounded-xl border border-codiq-border p-3";
const num = (value: number) => value.toLocaleString(LOCALE);
const pct = (value: number | null) => (value === null ? "—" : `${Math.round(value * 100)}٪`);
const score = (value: number | null) => (value === null ? "—" : `${value} / 5`);
const OFF = "متوقّف: لم يُربط المساعد الذكيّ بعد — يجيب بالقواعد والأزرار وحدها.";

function RatingCard({ title, side }: { title: string; side: Side }) {
  return (
    <div className={box}>
      <p className="text-sm font-bold">{title}</p>
      <p className="mt-1 text-sm">
        {num(side.count)} تقييم · المعدّل {score(side.averageScore)} · حُلّت{" "}
        {pct(side.resolvedRate)}
      </p>
    </div>
  );
}

function CostCard({ usage }: { usage: Usage }) {
  const usd = usage.estimatedUsd === null ? "—" : `$${usage.estimatedUsd}`;
  const ms = usage.averageLatencyMs === null ? "—" : `${num(usage.averageLatencyMs)} م.ث`;
  return (
    <div className={box}>
      <p className="text-sm font-bold">آخر {usage.days} يوماً</p>
      <p className="mt-1 text-sm">
        {num(usage.calls)} استدعاء · فهم {num(usage.routed)} · لم يتّضح {num(usage.unclear)} ·
        رُفض جوابه {num(usage.rejected)} · فشل {num(usage.failed)}
      </p>
      <p className="mt-1 text-sm">
        {num(usage.inputTokens)} رمز داخل · {num(usage.outputTokens)} رمز خارج · الكلفة
        التقديريّة {usd} · متوسّط الزمن {ms}
      </p>
    </div>
  );
}

export function AssistantTrial() {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    call<Usage>("/api/platform/messages/assistant-usage?days=30")
      .then(setUsage)
      .catch((failure: Error) => setError(failure.message));
  }, []);
  if (error) return <Notice tone="danger">{error}</Notice>;
  if (!usage) return <p className="text-sm">…</p>;
  return (
    <div className="space-y-3" data-testid="assistant-trial">
      <p className="text-sm" data-testid="assistant-trial-state">
        {usage.enabled ? `يعمل على ${usage.share}٪ من المحادثات (${usage.model}).` : OFF}
      </p>
      <CostCard usage={usage} />
      <div className="grid gap-2 sm:grid-cols-2">
        <RatingCard title="محادثات شارك فيها النموذج" side={usage.ratings.trial} />
        <RatingCard title="بقيّة المحادثات" side={usage.ratings.rest} />
      </div>
    </div>
  );
}
