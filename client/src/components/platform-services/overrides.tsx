/**
 * Platform services and availability — overrides. Split verbatim from PlatformServicesPanel.tsx
 * (review batch 7, ت-٣);
 * PlatformServicesPanel.tsx re-exports what it always exported.
 */
import { useState, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { LoaderCircle, ShieldOff } from "lucide-react";
import { type Override, api, label, input, stateTone } from "./shared";
import { fromBaghdadInput } from "@/lib/baghdad-time";

const OVERRIDE_STATES = [
  "AVAILABLE",
  "COMING_SOON",
  "DISABLED",
  "MAINTENANCE",
  "TEMPORARILY_UNAVAILABLE",
  "DEPRECATED",
  "RETIRED",
] as const;

const OVERRIDE_LABELS: Record<(typeof OVERRIDE_STATES)[number], string> = {
  AVAILABLE: "متاحة (فتحٌ قسريّ)",
  COMING_SOON: "قريباً",
  DISABLED: "معطّلة",
  MAINTENANCE: "تحت الصيانة",
  TEMPORARILY_UNAVAILABLE: "متوقّفة مؤقّتاً",
  DEPRECATED: "ستُوقف",
  RETIRED: "أُوقفت",
};

export function OverridesTab({ notify }: { notify: (message: string, failed?: boolean) => void }) {
  const [overrides, setOverrides] = useState<Override[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    scope: "store",
    storeSlug: "",
    merchantEmail: "",
    subjectKind: "capability",
    subjectCode: "",
    state: "DISABLED",
    reason: "",
    startsAt: "",
    endsAt: "",
  });
  const load = useCallback(
    async (cursor?: string | null) => {
      try {
        const page = await api<{ overrides: Override[]; nextCursor: string | null }>(
          `/api/platform/availability/overrides${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`
        );
        setOverrides((current) =>
          cursor && current ? [...current, ...page.overrides] : page.overrides
        );
        setNextCursor(page.nextCursor);
      } catch (error) {
        notify(error instanceof Error ? error.message : "تعذر تحميل التجاوزات.", true);
      }
    },
    [notify]
  );
  useEffect(() => {
    void load();
  }, [load]);

  async function submit() {
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        scope: form.scope,
        state: form.state,
        reason: form.reason,
      };
      if (form.scope === "store") body.storeSlug = form.storeSlug;
      if (form.scope === "merchant") body.merchantEmail = form.merchantEmail;
      if (form.subjectKind === "capability") body.capabilityCode = form.subjectCode;
      else body.serviceCode = form.subjectCode;
      if (form.startsAt) body.startsAt = fromBaghdadInput(form.startsAt);
      if (form.endsAt) body.endsAt = fromBaghdadInput(form.endsAt);
      await api("/api/platform/availability/overrides", {
        method: "POST",
        body: JSON.stringify(body),
      });
      notify("سُجّل التجاوز.");
      setForm((current) => ({ ...current, reason: "", subjectCode: "" }));
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "تعذر تسجيل التجاوز.", true);
    } finally {
      setSaving(false);
    }
  }
  async function revoke(id: string) {
    try {
      await api(`/api/platform/availability/overrides/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      notify("أُلغي التجاوز.");
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "تعذر الإلغاء.", true);
    }
  }

  return (
    <div className="space-y-5" data-testid="overrides-tab">
      <div className="rounded-[20px] border border-[var(--codiq-border)] bg-[var(--codiq-surface-sunken)] p-4">
        <p className="text-sm font-bold text-[var(--codiq-text)]">تجاوز جديد</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className={label}>النطاق</span>
            <select
              value={form.scope}
              onChange={(e) => setForm({ ...form, scope: e.target.value })}
              className={input}
              data-testid="override-scope"
            >
              <option value="store">متجر واحد</option>
              <option value="merchant">تاجر بكلّ متاجره</option>
              <option value="platform">المنصّة كلّها</option>
            </select>
          </label>
          {form.scope === "store" ? (
            <label className="block">
              <span className={label}>رابط المتجر (slug)</span>
              <input
                value={form.storeSlug}
                onChange={(e) => setForm({ ...form, storeSlug: e.target.value })}
                className={input}
                dir="ltr"
                data-testid="override-store"
              />
            </label>
          ) : null}
          {form.scope === "merchant" ? (
            <label className="block">
              <span className={label}>بريد التاجر</span>
              <input
                value={form.merchantEmail}
                onChange={(e) => setForm({ ...form, merchantEmail: e.target.value })}
                className={input}
                dir="ltr"
                data-testid="override-merchant"
              />
            </label>
          ) : null}
          <label className="block">
            <span className={label}>الموضوع</span>
            <select
              value={form.subjectKind}
              onChange={(e) => setForm({ ...form, subjectKind: e.target.value })}
              className={input}
            >
              <option value="capability">قدرة</option>
              <option value="service">خدمة كاملة</option>
            </select>
          </label>
          <label className="block">
            <span className={label}>
              رمز {form.subjectKind === "capability" ? "القدرة" : "الخدمة"}
            </span>
            <input
              value={form.subjectCode}
              onChange={(e) => setForm({ ...form, subjectCode: e.target.value })}
              placeholder={form.subjectKind === "capability" ? "delivery.manifest" : "delivery"}
              className={input}
              dir="ltr"
              data-testid="override-subject"
            />
          </label>
          <label className="block">
            <span className={label}>الحالة</span>
            <select
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
              className={input}
              data-testid="override-state"
            >
              {OVERRIDE_STATES.map((state) => (
                <option key={state} value={state}>
                  {OVERRIDE_LABELS[state]}
                </option>
              ))}
            </select>
          </label>
          <label className="block sm:col-span-3">
            <span className={label}>السبب (يقرؤه من يرفع التجاوز بعد شهور)</span>
            <input
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              maxLength={300}
              className={input}
              data-testid="override-reason"
            />
          </label>
          <label className="block">
            <span className={label}>من (اختياريّ)</span>
            <input
              type="datetime-local"
              value={form.startsAt}
              onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
              className={input}
            />
          </label>
          <label className="block">
            <span className={label}>إلى (اختياريّ)</span>
            <input
              type="datetime-local"
              value={form.endsAt}
              onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
              className={input}
            />
          </label>
        </div>
        <Button
          type="button"
          size="sm"
          disabled={saving || !form.subjectCode || form.reason.trim().length < 3}
          onClick={() => void submit()}
          className="mt-3 rounded-xl bg-[var(--codiq-accent)] hover:bg-[var(--codiq-accent-hover)]"
          data-testid="override-submit"
        >
          {saving ? (
            <LoaderCircle className="ml-1 h-4 w-4 animate-spin" />
          ) : (
            <ShieldOff className="ml-1 h-4 w-4" />
          )}
          سجّل التجاوز
        </Button>
      </div>
      <div>
        <p className="mb-2 text-sm font-bold text-[var(--codiq-text)]">التجاوزات الحيّة</p>
        {!overrides ? (
          <p className="text-sm text-[var(--codiq-text-muted)]">جارٍ التحميل…</p>
        ) : overrides.length === 0 ? (
          <p className="text-sm text-[var(--codiq-text-muted)]">
            لا تجاوزَ حيّاً — كلّ شيء على حالته الافتراضيّة.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--codiq-border)] rounded-[20px] border border-[var(--codiq-border)]">
            {overrides.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                data-testid="override-row"
              >
                <div>
                  <p className="font-semibold text-[var(--codiq-text)]">
                    {row.subject.name}{" "}
                    <span className="text-xs text-[var(--codiq-text-muted)]" dir="ltr">
                      {row.subject.code}
                    </span>{" "}
                    <span
                      className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-bold ${stateTone(row.state)}`}
                    >
                      {OVERRIDE_LABELS[row.state as keyof typeof OVERRIDE_LABELS] ?? row.state}
                    </span>
                  </p>
                  <p className="text-xs text-[var(--codiq-text-muted)]">
                    {row.scope === "platform"
                      ? "المنصّة كلّها"
                      : row.scope === "merchant"
                        ? `التاجر ${row.merchant?.businessName ?? ""} (${row.merchant?.email ?? ""})`
                        : `المتجر ${row.store?.name ?? ""} (${row.store?.slug ?? ""})`}{" "}
                    · {row.reason}
                    {row.endsAt ? ` · حتى ${new Date(row.endsAt).toLocaleString("ar-IQ")}` : ""}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-xl"
                  onClick={() => void revoke(row.id)}
                  data-testid="override-revoke"
                >
                  إلغاء
                </Button>
              </li>
            ))}
          </ul>
        )}
        {nextCursor ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3 rounded-xl"
            onClick={() => void load(nextCursor)}
          >
            حمّل المزيد
          </Button>
        ) : null}
      </div>
    </div>
  );
}
