/**
 * Platform services and availability — overrides. Split verbatim from PlatformServicesPanel.tsx
 * (review batch 7, ت-٣);
 * PlatformServicesPanel.tsx re-exports what it always exported.
 */
import { TargetField } from "@/components/platform-maintenance/target-fields";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { useState, useCallback, useEffect } from "react";
import { DateField } from "@/components/ui/date-field";
import { askFirst } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { LoaderCircle, ShieldOff } from "lucide-react";
import { type Override, api, label, stateTone } from "./shared";
import { askReach } from "@/lib/ask-reach";
import { SubjectSelect, subjectName, useServices } from "./subject-picker";
import { t } from "@/i18n";
import { fromBaghdadInput } from "@/lib/baghdad-time";
import { dayTime } from "@/lib/locale";
import { SelectField, TextField } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { LoadingLine } from "@/components/ui/loading-line";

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
  const services = useServices();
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

  /** ق-496: on the whole platform it reaches every merchant, so it asks and says how many. */
  const agreed = () =>
    form.scope !== "platform" ||
    askReach(
      t("reach.override", {
        name: subjectName(services, form.subjectCode),
        state: OVERRIDE_LABELS[form.state as keyof typeof OVERRIDE_LABELS],
      }),
      t("reach.overrideYes")
    );
  const targeted =
    form.scope === "platform" || (form.scope === "store" ? form.storeSlug : form.merchantEmail);

  async function submit() {
    setSaving(true);
    try {
      if (!(await agreed())) return;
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
  async function revoke(id: string, service: string) {
    if (!(await askFirst("serviceOverride", service))) return;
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
      <div className="rounded-[20px] border border-codiq-border bg-codiq-surface-sunken p-4">
        <p className="text-sm font-bold text-codiq-text">تجاوز جديد</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className={label}>على من</span>
            <SelectField
              value={form.scope}
              onChange={(e) => setForm({ ...form, scope: e.target.value })}
              data-testid="override-scope"
            >
              <option value="store">متجر واحد</option>
              <option value="merchant">تاجر بكلّ متاجره</option>
              <option value="platform">المنصّة كلّها</option>
            </SelectField>
          </label>
          <TargetField
            form={form}
            onChange={(change) => setForm({ ...form, ...change })}
            labelClass={label}
            testPrefix="override"
          />
          <label className="block">
            <span className={label}>الموضوع</span>
            <SelectField
              value={form.subjectKind}
              onChange={(e) =>
                setForm({ ...form, subjectKind: e.target.value, subjectCode: "" })
              }
              data-testid="override-kind"
            >
              <option value="capability">ميزة</option>
              <option value="service">خدمة كاملة</option>
            </SelectField>
          </label>
          <SubjectSelect
            services={services}
            kind={form.subjectKind === "capability" ? "capability" : "service"}
            label={t(
              form.subjectKind === "capability" ? "subjects.feature" : "subjects.service"
            )}
            labelClass={label}
            value={form.subjectCode}
            onChange={(subjectCode) => setForm({ ...form, subjectCode })}
            testId="override-subject"
          />
          <label className="block">
            <span className={label}>الحالة</span>
            <SelectField
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
              data-testid="override-state"
            >
              {OVERRIDE_STATES.map((state) => (
                <option key={state} value={state}>
                  {OVERRIDE_LABELS[state]}
                </option>
              ))}
            </SelectField>
          </label>
          <label className="block sm:col-span-3">
            <span className={label}>السبب (يقرؤه من يرفع التجاوز بعد شهور)</span>
            <TextField
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              maxLength={300}
              data-testid="override-reason"
            />
          </label>
          <label className="block">
            <span className={label}>من (اختياريّ)</span>
            <DateField
              type="datetime-local"
              value={form.startsAt}
              onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
            />
          </label>
          <label className="block">
            <span className={label}>إلى (اختياريّ)</span>
            <DateField
              type="datetime-local"
              value={form.endsAt}
              onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
            />
          </label>
        </div>
        <Button
          type="button"
          size="sm"
          disabled={saving || !targeted || !form.subjectCode || form.reason.trim().length < 3}
          onClick={() => void submit()}
          className="mt-3 bg-codiq-accent hover:bg-codiq-accent-hover"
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
        <p className="mb-2 text-sm font-bold text-codiq-text">التجاوزات الحيّة</p>
        {!overrides ? (
          <LoadingLine />
        ) : overrides.length === 0 ? (
          <p className="text-sm text-codiq-text-muted">
            لا تجاوزَ حيّاً — كلّ شيء على حالته الافتراضيّة.
          </p>
        ) : (
          <ul className="divide-y divide-codiq-border rounded-[20px] border border-codiq-border">
            {overrides.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                data-testid="override-row"
              >
                <div>
                  <p className="font-semibold text-codiq-text">
                    {row.subject.name}{" "}
                    <Badge size="sm" className={`ml-2 ${stateTone(row.state)}`}>
                      {OVERRIDE_LABELS[row.state as keyof typeof OVERRIDE_LABELS] ?? row.state}
                    </Badge>
                  </p>
                  <p className="text-xs text-codiq-text-muted">
                    {row.scope === "platform"
                      ? "المنصّة كلّها"
                      : row.scope === "merchant"
                        ? `التاجر ${row.merchant?.businessName ?? ""} (${row.merchant?.email ?? ""})`
                        : `المتجر ${row.store?.name ?? ""} (${row.store?.slug ?? ""})`}{" "}
                    · {row.reason}
                    {row.endsAt ? ` · حتى ${dayTime(row.endsAt)}` : ""}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void revoke(row.id, row.subject.name)}
                  data-testid="override-revoke"
                >
                  إلغاء
                </Button>
              </li>
            ))}
          </ul>
        )}
        <LoadMoreButton
          cursor={nextCursor}
          busy={false}
          onLoad={(after) => void load(after)}
        />
      </div>
    </div>
  );
}
