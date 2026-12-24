/**
 * Platform maintenance and incidents — windows. Split verbatim from PlatformMaintenancePanel.tsx
 * (review batch 7, ت-٣);
 * PlatformMaintenancePanel.tsx re-exports what it always exported.
 */
import { TargetField } from "@/components/platform-maintenance/target-fields";
import { FromTo } from "@/components/FromTo";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { useState } from "react";
import { CalendarClock, LoaderCircle } from "lucide-react";
import { DateField } from "@/components/ui/date-field";
import { askFirst } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { type WindowView, api, label, toIso } from "./shared";
import { PHASE_LABELS, SCOPE_LABELS, phaseTone } from "./shared";
import {
  SubjectList,
  SubjectSelect,
  subjectName,
  subjectNames,
  useServices,
} from "@/components/platform-services/subject-picker";
import { t } from "@/i18n";
import { askReach } from "@/lib/ask-reach";
import { SelectField, TextField } from "@/components/ui/field";
import { NotRead } from "@/components/ui/not-read";
import { usePaged } from "@/messaging/usePaged";
import { Badge } from "@/components/ui/badge";
import { LoadingLine } from "@/components/ui/loading-line";

export function MaintenanceTab({
  notify,
}: {
  notify: (message: string, failed?: boolean) => void;
}) {
  const services = useServices();
  const [live, setLive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    scope: "platform",
    serviceCode: "",
    capabilityCode: "",
    merchantEmail: "",
    storeSlug: "",
    startsAt: "",
    endsAt: "",
    messageAr: "",
    messageEn: "",
    affects: [] as string[],
  });

  const list = usePaged<WindowView>(`/api/platform/maintenance-windows?live=${live}`, "windows");
  const { rows: windows, reload: load } = list;

  /** ق-496: unless it is for one merchant or one store, it reaches everyone: it asks first. */
  const agreed = () => {
    if (form.scope === "merchant" || form.scope === "store") return true;
    const code = form.scope === "service" ? form.serviceCode : form.capabilityCode;
    const name = form.scope === "platform" ? t("reach.windowAll") : subjectName(services, code);
    return askReach(t("reach.window", { name }), t("reach.windowYes"));
  };

  async function submit() {
    setSaving(true);
    try {
      if (!(await agreed())) return;
      const body: Record<string, unknown> = {
        scope: form.scope,
        startsAt: toIso(form.startsAt),
        endsAt: toIso(form.endsAt),
        messageAr: form.messageAr,
        messageEn: form.messageEn || undefined,
      };
      if (form.scope === "service") body.serviceCode = form.serviceCode;
      if (form.scope === "capability") body.capabilityCode = form.capabilityCode;
      if (form.scope === "merchant") body.merchantEmail = form.merchantEmail;
      if (form.scope === "store") body.storeSlug = form.storeSlug;
      if (form.scope === "platform" || form.scope === "merchant" || form.scope === "store")
        body.affects = form.affects;
      await api("/api/platform/maintenance-windows", {
        method: "POST",
        body: JSON.stringify(body),
      });
      notify("سُجّلت نافذة الصيانة — من يمسّه الأمر يصله إشعار.");
      setForm((current) => ({ ...current, messageAr: "", messageEn: "", affects: [] }));
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "تعذر تسجيل النافذة.", true);
    } finally {
      setSaving(false);
    }
  }
  async function cancel(id: string) {
    if (!(await askFirst("maintenance"))) return;
    try {
      await api(`/api/platform/maintenance-windows/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      notify("أُلغيت النافذة.");
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "تعذر الإلغاء.", true);
    }
  }

  const canSubmit =
    form.startsAt &&
    form.endsAt &&
    form.messageAr.trim().length >= 3 &&
    (form.scope !== "service" || form.serviceCode) &&
    (form.scope !== "capability" || form.capabilityCode) &&
    (form.scope !== "merchant" || form.merchantEmail) &&
    (form.scope !== "store" || form.storeSlug);

  return (
    <div className="space-y-5" data-testid="maintenance-tab">
      <div className="rounded-[20px] border border-codiq-border bg-codiq-surface-sunken p-4">
        <p className="flex items-center gap-2 text-sm font-bold text-codiq-text">
          <CalendarClock className="h-4 w-4 text-codiq-accent" /> نافذة صيانة جديدة
        </p>
        <p className="mt-1 text-xs leading-5 text-codiq-text-muted">
          تبدأ وتنتهي بنفسها بتوقيت بغداد. التجّار الذين تمسّهم يصلهم إشعار عند التسجيل وعند
          الانتهاء؛ الزبائن يقرؤون رسالتك حيث تتوقّف الخدمة.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className={label}>على من</span>
            <SelectField
              value={form.scope}
              onChange={(e) => setForm({ ...form, scope: e.target.value })}
              data-testid="window-scope"
            >
              {(Object.keys(SCOPE_LABELS) as (keyof typeof SCOPE_LABELS)[]).map((scope) => (
                <option key={scope} value={scope}>
                  {SCOPE_LABELS[scope]}
                </option>
              ))}
            </SelectField>
          </label>
          {form.scope === "service" ? (
            <SubjectSelect
              services={services}
              kind="service"
              label={t("subjects.service")}
              labelClass={label}
              value={form.serviceCode}
              onChange={(serviceCode) => setForm({ ...form, serviceCode })}
              testId="window-service"
            />
          ) : null}
          {form.scope === "capability" ? (
            <SubjectSelect
              services={services}
              kind="capability"
              label={t("subjects.feature")}
              labelClass={label}
              value={form.capabilityCode}
              onChange={(capabilityCode) => setForm({ ...form, capabilityCode })}
              testId="window-capability"
            />
          ) : null}
          <TargetField
            form={form}
            onChange={(change) => setForm({ ...form, ...change })}
            labelClass={label}
            testPrefix="window"
          />
          <label className="block">
            <span className={label}>من</span>
            <DateField
              type="datetime-local"
              value={form.startsAt}
              onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
              data-testid="window-starts"
            />
          </label>
          <label className="block">
            <span className={label}>إلى</span>
            <DateField
              type="datetime-local"
              value={form.endsAt}
              onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
              data-testid="window-ends"
            />
          </label>
          <label className="block sm:col-span-3">
            <span className={label}>الرسالة العربيّة (يقرؤها الزبون والتاجر)</span>
            <TextField
              value={form.messageAr}
              onChange={(e) => setForm({ ...form, messageAr: e.target.value })}
              maxLength={500}
              placeholder="مثال: نرقّي خدمة التوصيل — بيان الشحنات يعود في الموعد المذكور"
              data-testid="window-message"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className={label}>الرسالة الإنكليزيّة (اختياريّ)</span>
            <TextField
              value={form.messageEn}
              onChange={(e) => setForm({ ...form, messageEn: e.target.value })}
              maxLength={500}
              dir="ltr"
            />
          </label>
          {form.scope === "platform" || form.scope === "merchant" || form.scope === "store" ? (
            <SubjectList
              services={services}
              label={t("subjects.windowOnly")}
              labelClass={label}
              chosen={form.affects}
              onChange={(affects) => setForm({ ...form, affects })}
              testId="window-affects"
            />
          ) : null}
        </div>
        <Button
          type="button"
          size="sm"
          disabled={saving || !canSubmit}
          onClick={() => void submit()}
          className="mt-3 bg-codiq-accent hover:bg-codiq-accent-hover"
          data-testid="window-submit"
        >
          {saving ? (
            <LoaderCircle className="ml-1 h-4 w-4 animate-spin" />
          ) : (
            <CalendarClock className="ml-1 h-4 w-4" />
          )}
          سجّل النافذة
        </Button>
      </div>
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold text-codiq-text">
            {live ? "النوافذ القادمة والجارية" : "كلّ النوافذ"}
          </p>
          <Button
            variant="text"
            type="button"
            onClick={() => setLive((current) => !current)}
            data-testid="window-toggle-live"
          >
            {live ? "أظهر المنتهية والملغاة" : "القادمة والجارية فقط"}
          </Button>
        </div>
        {list.failure ? <NotRead why={list.failure} onRetry={() => void load()} /> : null}
        {!windows ? (
          list.failure ? null : <LoadingLine />
        ) : windows.length === 0 ? (
          <p className="text-sm text-codiq-text-muted">
            لا نافذةَ صيانة{live ? " قادمة أو جارية" : ""}.
          </p>
        ) : (
          <ul className="divide-y divide-codiq-border rounded-[20px] border border-codiq-border">
            {windows.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                data-testid="window-row"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-codiq-text">
                    {row.subject}{" "}
                    <Badge size="sm" className={`mr-1 ${phaseTone(row.phase)}`}>
                      {PHASE_LABELS[row.phase]}
                    </Badge>{" "}
                    <span className="text-xs text-codiq-text-muted">
                      {SCOPE_LABELS[row.scope]}
                    </span>
                  </p>
                  <p className="text-xs text-codiq-text-muted">
                    <FromTo from={row.startsAtLocal} to={row.endsAtLocal} />{" "}
                    (بغداد) · {row.messageAr}
                    {row.affects.length ? ` · ${subjectNames(services, row.affects)}` : ""}
                  </p>
                </div>
                {row.phase === "upcoming" || row.phase === "active" ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void cancel(row.id)}
                    data-testid="window-cancel"
                  >
                    {row.phase === "active" ? "أنهِ الآن" : "إلغاء"}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <LoadMoreButton
          cursor={list.nextCursor}
          busy={list.busy}
          onLoad={() => void list.more()}
        />
      </div>
    </div>
  );
}
