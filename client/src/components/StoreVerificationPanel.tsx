/**
 * MD-6 — the owner's verification screen for one store.
 *
 * The evidence is shown first and the button second, on purpose. The criteria
 * are computed live from the store's real figures so the owner grants a badge on
 * facts, and can tell a merchant exactly which figure is short. Nothing here
 * auto-grants: meeting every criterion enables an argument, not an action.
 */
import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, Check, LoaderCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NotRead } from "@/components/ui/not-read";
import { Notice } from "@/components/ui/notice";
import { LOCALE, numberFormat as number } from "@/lib/locale";
import { LoadingLine } from "@/components/ui/loading-line";
import { Badge } from "@/components/ui/badge";
import { TextAreaField } from "@/components/ui/field";
import { Card } from "@/components/ui/card";
import { dashboardApi } from "@/lib/dashboard-api";
import { usePlatformMay } from "@/lib/platform-may";

type Evidence = {
  code: string;
  label: string;
  value: number | null;
  threshold: number;
  met: boolean;
};
type Verification = {
  storeSlug: string;
  storeName: string;
  verified: boolean;
  verifiedAt: string | null;
  verifiedBy: { id: string; displayName: string } | null;
  note: string | null;
  evidence: Evidence[];
  meetsAll: boolean;
};

const day = (value: string) =>
  new Intl.DateTimeFormat(LOCALE, { year: "numeric", month: "long", day: "numeric" }).format(
    new Date(value)
  );
/**
 * `completion_rate` is the only criterion measured in percent, and the only one
 * that can be null — a store with no orders has no rate. It shows as «—», not as
 * a zero it never scored.
 */
const shown = (item: Evidence) => {
  if (item.value === null) return "—";
  return item.code === "completion_rate"
    ? `${number.format(item.value)}٪`
    : number.format(item.value);
};

export function StoreVerificationPanel({ storeSlug }: { storeSlug: string }) {
  const [state, setState] = useState<Verification | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const isOwner = usePlatformMay()("owner");
  const [failure, setFailure] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const body = await dashboardApi<{ verification: Verification }>(
        `/api/platform/stores/${encodeURIComponent(storeSlug)}/verification`,
        {},
        "تعذر تحميل حالة التوثيق."
      );
      setState(body.verification);
      setNote(body.verification.note ?? "");
      setFailure(null);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "خطأ غير متوقع.");
    }
  }, [storeSlug]);
  useEffect(() => {
    void load();
  }, [load]);

  async function decide(verified: boolean) {
    setBusy(true);
    try {
      const body = await dashboardApi<{ verification: Verification }>(
        `/api/platform/stores/${encodeURIComponent(storeSlug)}/verification`,
        {
          method: "PUT",
          body: JSON.stringify({
            verified,
            ...(verified && note.trim() ? { note: note.trim() } : {}),
          }),
        },
        "تعذر حفظ القرار."
      );
      setState(body.verification);
      setNote(body.verification.note ?? "");
      setFailure(null);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "خطأ غير متوقع.");
    } finally {
      setBusy(false);
    }
  }

  if (failure && !state) return <NotRead why={failure} onRetry={() => void load()} />;
  if (!state) return <LoadingLine />;

  return (
    <Card as="section" look="lg soft" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-black text-codiq-accent-strong">
            <BadgeCheck className="h-4 w-4" /> توثيق المتجر
          </p>
          <p className="mt-0.5 text-xs text-codiq-text-secondary">
            شارة تمنحها المنصة وتظهر للزبائن في واجهة المتجر.
          </p>
        </div>
        {state.verified ? (
          <Badge tone="success" size="lg">
            موثّق منذ {state.verifiedAt ? day(state.verifiedAt) : "—"}
          </Badge>
        ) : (
          <Badge tone="neutral" size="lg">غير موثّق</Badge>
        )}
      </div>

      {state.verified && state.verifiedBy ? (
        <p className="text-xs text-codiq-text-secondary">
          منحها: <b className="font-bold">{state.verifiedBy.displayName}</b>
        </p>
      ) : null}

      <ul className="grid gap-2 sm:grid-cols-2">
        {state.evidence.map((item) => (
          <li
            key={item.code}
            className="flex items-center justify-between gap-3 rounded-2xl bg-codiq-surface-sunken px-3.5 py-2.5"
          >
            <span className="flex min-w-0 items-center gap-2 text-[13px] font-semibold text-codiq-text">
              {/* The mark is never the only signal: the figure beside it says the same thing in
                 numbers. */}
              {item.met ? (
                <Check
                  className="h-4 w-4 shrink-0 text-codiq-success"
                  aria-hidden="true"
                />
              ) : (
                <X
                  className="h-4 w-4 shrink-0 text-codiq-negative-icon"
                  aria-hidden="true"
                />
              )}
              <span className="truncate">{item.label}</span>
            </span>
            <span
              className={`shrink-0 text-[13px] font-black tabular-nums ${item.met ? "text-codiq-success" : "text-codiq-text-muted"}`}
            >
              {shown(item)}
              <span className="sr-only">
                {" "}
                {item.met ? "مستوفى" : item.value === null ? "لا توجد بيانات بعد" : "غير مستوفى"}
              </span>
            </span>
          </li>
        ))}
      </ul>

      <p className="text-xs font-semibold text-codiq-text-secondary">
        {state.meetsAll
          ? "يستوفي المتجر كل المعايير. القرار يبقى قرارك — الأرقام تدعمه ولا تتخذه."
          : "لا يستوفي المتجر كل المعايير بعد. تستطيع التوثيق رغم ذلك إن كان لديك سبب خارج الأرقام."}
      </p>

      {isOwner ? (
        <>
          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-codiq-text-secondary">
              ملاحظة (اختيارية، حتى 500 حرف)
            </span>
            <TextAreaField
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={500}
              rows={2}
              placeholder="مثال: زيارة ميدانية وتحقق من السجل التجاري"
            />
            {/* Said before he types it, not after: the note travels to the merchant. */}
            <span className="block text-[11px] text-codiq-text-muted">
              تظهر هذه الملاحظة للتاجر في سجل متجره. لا تضع فيها ما لا تريده أن يقرأه.
            </span>
          </label>

          <Notice tone="danger">{failure}</Notice>

          <div className="flex flex-wrap gap-2">
            {state.verified ? (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => void decide(false)}
                className="border-codiq-danger-border text-codiq-danger hover:bg-codiq-danger-soft"
              >
                {busy ? <LoaderCircle className="ml-1 h-4 w-4 animate-spin" /> : null}سحب التوثيق
              </Button>
            ) : (
              <Button
                type="button"
                disabled={busy}
                onClick={() => void decide(true)}
                className="bg-codiq-accent hover:bg-codiq-accent-hover"
              >
                {busy ? (
                  <LoaderCircle className="ml-1 h-4 w-4 animate-spin" />
                ) : (
                  <BadgeCheck className="ml-1 h-4 w-4" />
                )}
                منح التوثيق
              </Button>
            )}
            {state.verified ? (
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => void decide(true)}
                className="text-codiq-text-secondary"
              >
                تحديث الملاحظة
              </Button>
            ) : null}
          </div>
        </>
      ) : null}
    </Card>
  );
}
