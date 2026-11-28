/**
 * Platform maintenance and incidents — windows. Split verbatim from PlatformMaintenancePanel.tsx
 * (review batch 7, ت-٣);
 * PlatformMaintenancePanel.tsx re-exports what it always exported.
 */
import { useState, useCallback, useEffect } from "react";
import { CalendarClock, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  type WindowView,
  api,
  toIso,
  parseCodes,
  label,
  input,
  SCOPE_LABELS,
  phaseTone,
  PHASE_LABELS,
} from "./shared";

export function MaintenanceTab({
  notify,
}: {
  notify: (message: string, failed?: boolean) => void;
}) {
  const [windows, setWindows] = useState<WindowView[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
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
    affects: "",
  });

  const load = useCallback(
    async (cursor?: string | null) => {
      try {
        const page = await api<{ windows: WindowView[]; nextCursor: string | null }>(
          `/api/platform/maintenance-windows?live=${live ? "true" : "false"}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`
        );
        setWindows((current) => (cursor && current ? [...current, ...page.windows] : page.windows));
        setNextCursor(page.nextCursor);
      } catch (error) {
        notify(error instanceof Error ? error.message : "تعذر تحميل نوافذ الصيانة.", true);
      }
    },
    [live, notify]
  );
  useEffect(() => {
    void load();
  }, [load]);

  async function submit() {
    setSaving(true);
    try {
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
        body.affects = parseCodes(form.affects);
      await api("/api/platform/maintenance-windows", {
        method: "POST",
        body: JSON.stringify(body),
      });
      notify("سُجّلت نافذة الصيانة — من يمسّه الأمر يصله إشعار.");
      setForm((current) => ({ ...current, messageAr: "", messageEn: "", affects: "" }));
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "تعذر تسجيل النافذة.", true);
    } finally {
      setSaving(false);
    }
  }
  async function cancel(id: string) {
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
      <div className="rounded-[20px] border border-[var(--codiq-border)] bg-[var(--codiq-surface-sunken)] p-4">
        <p className="flex items-center gap-2 text-sm font-bold text-[var(--codiq-text)]">
          <CalendarClock className="h-4 w-4 text-[var(--codiq-accent)]" /> نافذة صيانة جديدة
        </p>
        <p className="mt-1 text-xs leading-5 text-[var(--codiq-text-muted)]">
          تبدأ وتنتهي بنفسها بتوقيت بغداد. التجّار الذين تمسّهم يصلهم إشعار عند التسجيل وعند
          الانتهاء؛ الزبائن يقرؤون رسالتك حيث تتوقّف الخدمة.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className={label}>النطاق</span>
            <select
              value={form.scope}
              onChange={(e) => setForm({ ...form, scope: e.target.value })}
              className={input}
              data-testid="window-scope"
            >
              {(Object.keys(SCOPE_LABELS) as (keyof typeof SCOPE_LABELS)[]).map((scope) => (
                <option key={scope} value={scope}>
                  {SCOPE_LABELS[scope]}
                </option>
              ))}
            </select>
          </label>
          {form.scope === "service" ? (
            <label className="block">
              <span className={label}>رمز الخدمة</span>
              <input
                value={form.serviceCode}
                onChange={(e) => setForm({ ...form, serviceCode: e.target.value })}
                placeholder="delivery"
                className={input}
                dir="ltr"
                data-testid="window-service"
              />
            </label>
          ) : null}
          {form.scope === "capability" ? (
            <label className="block">
              <span className={label}>رمز القدرة</span>
              <input
                value={form.capabilityCode}
                onChange={(e) => setForm({ ...form, capabilityCode: e.target.value })}
                placeholder="delivery.manifest"
                className={input}
                dir="ltr"
                data-testid="window-capability"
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
                data-testid="window-merchant"
              />
            </label>
          ) : null}
          {form.scope === "store" ? (
            <label className="block">
              <span className={label}>رابط المتجر (slug)</span>
              <input
                value={form.storeSlug}
                onChange={(e) => setForm({ ...form, storeSlug: e.target.value })}
                className={input}
                dir="ltr"
                data-testid="window-store"
              />
            </label>
          ) : null}
          <label className="block">
            <span className={label}>من</span>
            <input
              type="datetime-local"
              value={form.startsAt}
              onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
              className={input}
              data-testid="window-starts"
            />
          </label>
          <label className="block">
            <span className={label}>إلى</span>
            <input
              type="datetime-local"
              value={form.endsAt}
              onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
              className={input}
              data-testid="window-ends"
            />
          </label>
          <label className="block sm:col-span-3">
            <span className={label}>الرسالة العربيّة (يقرؤها الزبون والتاجر)</span>
            <input
              value={form.messageAr}
              onChange={(e) => setForm({ ...form, messageAr: e.target.value })}
              maxLength={500}
              placeholder="مثال: نرقّي خوادم التوصيل — بيان الشحنات يعود في الموعد المذكور"
              className={input}
              data-testid="window-message"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className={label}>الرسالة الإنكليزيّة (اختياريّ)</span>
            <input
              value={form.messageEn}
              onChange={(e) => setForm({ ...form, messageEn: e.target.value })}
              maxLength={500}
              className={input}
              dir="ltr"
            />
          </label>
          {form.scope === "platform" || form.scope === "merchant" || form.scope === "store" ? (
            <label className="block">
              <span className={label}>يقتصر على (رموز، اختياريّ)</span>
              <input
                value={form.affects}
                onChange={(e) => setForm({ ...form, affects: e.target.value })}
                placeholder="delivery.manifest, pos"
                className={input}
                dir="ltr"
                data-testid="window-affects"
              />
            </label>
          ) : null}
        </div>
        <Button
          type="button"
          size="sm"
          disabled={saving || !canSubmit}
          onClick={() => void submit()}
          className="mt-3 rounded-xl bg-[var(--codiq-accent)] hover:bg-[var(--codiq-accent-hover)]"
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
          <p className="text-sm font-bold text-[var(--codiq-text)]">
            {live ? "النوافذ القادمة والجارية" : "كلّ النوافذ"}
          </p>
          <button
            type="button"
            onClick={() => setLive((current) => !current)}
            className="text-xs font-bold text-[var(--codiq-accent)]"
            data-testid="window-toggle-live"
          >
            {live ? "أظهر المنتهية والملغاة" : "القادمة والجارية فقط"}
          </button>
        </div>
        {!windows ? (
          <p className="text-sm text-[var(--codiq-text-muted)]">جارٍ التحميل…</p>
        ) : windows.length === 0 ? (
          <p className="text-sm text-[var(--codiq-text-muted)]">
            لا نافذةَ صيانة{live ? " قادمة أو جارية" : ""}.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--codiq-border)] rounded-[20px] border border-[var(--codiq-border)]">
            {windows.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                data-testid="window-row"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[var(--codiq-text)]">
                    {row.subject}{" "}
                    <span
                      className={`mr-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${phaseTone(row.phase)}`}
                    >
                      {PHASE_LABELS[row.phase]}
                    </span>{" "}
                    <span className="text-xs text-[var(--codiq-text-muted)]">
                      {SCOPE_LABELS[row.scope]}
                    </span>
                  </p>
                  <p className="text-xs text-[var(--codiq-text-muted)]">
                    <span dir="ltr">
                      {row.startsAtLocal} → {row.endsAtLocal}
                    </span>{" "}
                    (بغداد) · {row.messageAr}
                    {row.affects.length ? <span dir="ltr"> · {row.affects.join(", ")}</span> : null}
                  </p>
                </div>
                {row.phase === "upcoming" || row.phase === "active" ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-xl"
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
        {nextCursor ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3 rounded-xl"
            onClick={() => void load(nextCursor)}
          >
            تحميل المزيد
          </Button>
        ) : null}
      </div>
    </div>
  );
}
