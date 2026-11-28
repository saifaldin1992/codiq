/**
 * Platform maintenance and incidents — incidents. Split verbatim from
 * PlatformMaintenancePanel.tsx (review batch 7, ت-٣);
 * PlatformMaintenancePanel.tsx re-exports what it always exported.
 */
import { useState, useCallback, useEffect } from "react";
import { CircleAlert, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  type IncidentView,
  api,
  parseCodes,
  label,
  input,
  severityTone,
  STATUS_OPTIONS,
} from "./shared";

export function IncidentsTab({ notify }: { notify: (message: string, failed?: boolean) => void }) {
  const [incidents, setIncidents] = useState<IncidentView[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [open, setOpen] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: "",
    severity: "minor",
    publicMessage: "",
    affects: "",
    blocks: false,
  });
  const [updates, setUpdates] = useState<
    Record<string, { status: IncidentView["status"]; message: string }>
  >({});

  const load = useCallback(
    async (cursor?: string | null) => {
      try {
        const page = await api<{ incidents: IncidentView[]; nextCursor: string | null }>(
          `/api/platform/incidents?open=${open ? "true" : "false"}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`
        );
        setIncidents((current) =>
          cursor && current ? [...current, ...page.incidents] : page.incidents
        );
        setNextCursor(page.nextCursor);
      } catch (error) {
        notify(error instanceof Error ? error.message : "تعذر تحميل الحوادث.", true);
      }
    },
    [open, notify]
  );
  useEffect(() => {
    void load();
  }, [load]);

  async function submit() {
    setSaving(true);
    try {
      await api("/api/platform/incidents", {
        method: "POST",
        body: JSON.stringify({
          title: form.title,
          severity: form.severity,
          publicMessage: form.publicMessage,
          affects: parseCodes(form.affects),
          blocks: form.blocks,
        }),
      });
      notify(
        form.blocks
          ? "فُتح الحادث — القدرات المتأثّرة موقوفة حتى يُحلّ."
          : "فُتح الحادث — التجّار يقرؤونه في لوحاتهم."
      );
      setForm({ title: "", severity: "minor", publicMessage: "", affects: "", blocks: false });
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "تعذر فتح الحادث.", true);
    } finally {
      setSaving(false);
    }
  }
  async function post(incident: IncidentView) {
    const draft = updates[incident.id] ?? { status: incident.status, message: "" };
    try {
      await api(`/api/platform/incidents/${encodeURIComponent(incident.id)}/updates`, {
        method: "POST",
        body: JSON.stringify({ status: draft.status, message: draft.message }),
      });
      notify(draft.status === "resolved" ? "حُلّ الحادث." : "سُجّل التحديث.");
      setUpdates((current) => ({
        ...current,
        [incident.id]: { status: draft.status, message: "" },
      }));
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "تعذر تسجيل التحديث.", true);
    }
  }

  return (
    <div className="space-y-5" data-testid="incidents-tab">
      <div className="rounded-[20px] border border-[var(--codiq-border)] bg-[var(--codiq-surface-sunken)] p-4">
        <p className="flex items-center gap-2 text-sm font-bold text-[var(--codiq-text)]">
          <CircleAlert className="h-4 w-4 text-[var(--codiq-danger)]" /> حادث جديد
        </p>
        <p className="mt-1 text-xs leading-5 text-[var(--codiq-text-muted)]">
          الرسالة العامّة يقرؤها التجّار في لوحاتهم فوراً؛ إن اخترت «يحجب» تتوقّف القدرات المتأثّرة
          فعلاً حتى تحلّه.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="block sm:col-span-2">
            <span className={label}>العنوان (للمنصّة)</span>
            <input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              maxLength={160}
              className={input}
              data-testid="incident-title"
            />
          </label>
          <label className="block">
            <span className={label}>الشدّة</span>
            <select
              value={form.severity}
              onChange={(e) => setForm({ ...form, severity: e.target.value })}
              className={input}
              data-testid="incident-severity"
            >
              <option value="minor">طفيف</option>
              <option value="major">كبير</option>
              <option value="critical">حرج</option>
            </select>
          </label>
          <label className="block sm:col-span-3">
            <span className={label}>الرسالة العامّة (للتجّار، وللزبائن إن حجب)</span>
            <input
              value={form.publicMessage}
              onChange={(e) => setForm({ ...form, publicMessage: e.target.value })}
              maxLength={1000}
              className={input}
              data-testid="incident-message"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className={label}>يؤثّر في (رموز خدمات أو قدرات، فارغ = الكلّ)</span>
            <input
              value={form.affects}
              onChange={(e) => setForm({ ...form, affects: e.target.value })}
              placeholder="delivery.cod_reconciliation, pos"
              className={input}
              dir="ltr"
              data-testid="incident-affects"
            />
          </label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm font-bold text-[var(--codiq-text)]">
            <input
              type="checkbox"
              checked={form.blocks}
              onChange={(e) => setForm({ ...form, blocks: e.target.checked })}
              data-testid="incident-blocks"
            />{" "}
            يحجب القدرات المتأثّرة
          </label>
        </div>
        <Button
          type="button"
          size="sm"
          disabled={saving || form.title.trim().length < 3 || form.publicMessage.trim().length < 3}
          onClick={() => void submit()}
          className="mt-3 rounded-xl bg-[var(--codiq-danger)] text-white hover:bg-[var(--codiq-danger-hover)]"
          data-testid="incident-submit"
        >
          {saving ? (
            <LoaderCircle className="ml-1 h-4 w-4 animate-spin" />
          ) : (
            <CircleAlert className="ml-1 h-4 w-4" />
          )}
          افتح الحادث
        </Button>
      </div>
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold text-[var(--codiq-text)]">
            {open ? "الحوادث المفتوحة" : "كلّ الحوادث"}
          </p>
          <button
            type="button"
            onClick={() => setOpen((current) => !current)}
            className="text-xs font-bold text-[var(--codiq-accent)]"
            data-testid="incident-toggle-open"
          >
            {open ? "أظهر المحلولة أيضاً" : "المفتوحة فقط"}
          </button>
        </div>
        {!incidents ? (
          <p className="text-sm text-[var(--codiq-text-muted)]">جارٍ التحميل…</p>
        ) : incidents.length === 0 ? (
          <p className="text-sm text-[var(--codiq-text-muted)]">لا حادثَ مفتوحاً — كلّ شيء يعمل.</p>
        ) : (
          <ul className="space-y-3">
            {incidents.map((incident) => {
              const draft = updates[incident.id] ?? { status: incident.status, message: "" };
              return (
                <li
                  key={incident.id}
                  className="rounded-[20px] border border-[var(--codiq-border)] p-4 text-sm"
                  data-testid="incident-row"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-[var(--codiq-text)]">
                      {incident.title}{" "}
                      <span
                        className={`mr-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${severityTone(incident.severity)}`}
                      >
                        {incident.severityLabel}
                      </span>{" "}
                      <span className="mr-1 rounded-full bg-[var(--codiq-neutral-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--codiq-text-secondary)]">
                        {incident.statusLabel}
                      </span>
                      {incident.blocks ? (
                        <span className="mr-1 rounded-full bg-[var(--codiq-danger-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--codiq-danger)]">
                          يحجب
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs text-[var(--codiq-text-muted)]" dir="ltr">
                      {incident.affects.length ? incident.affects.join(", ") : "المنصّة كلّها"}
                    </p>
                  </div>
                  <p className="mt-1 text-[var(--codiq-text-secondary)]">
                    {incident.publicMessage}
                  </p>
                  <ul className="mt-2 space-y-1 border-r-2 border-[var(--codiq-border)] pr-3 text-xs text-[var(--codiq-text-muted)]">
                    {incident.updates.map((update) => (
                      <li key={update.id}>
                        <span className="font-bold text-[var(--codiq-text-secondary)]">
                          {update.statusLabel}
                        </span>{" "}
                        — {update.message}{" "}
                        <span dir="ltr">
                          {new Date(update.createdAt).toLocaleString("ar-IQ", {
                            timeZone: "Asia/Baghdad",
                          })}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {incident.status !== "resolved" ? (
                    <div className="mt-3 grid gap-2 sm:grid-cols-[160px_minmax(0,1fr)_auto]">
                      <select
                        value={draft.status}
                        onChange={(e) =>
                          setUpdates({
                            ...updates,
                            [incident.id]: {
                              ...draft,
                              status: e.target.value as IncidentView["status"],
                            },
                          })
                        }
                        className={input}
                        data-testid="incident-update-status"
                      >
                        {STATUS_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                      <input
                        value={draft.message}
                        onChange={(e) =>
                          setUpdates({
                            ...updates,
                            [incident.id]: { ...draft, message: e.target.value },
                          })
                        }
                        placeholder="ما الذي تغيّر؟"
                        maxLength={1000}
                        className={input}
                        data-testid="incident-update-message"
                      />
                      <Button
                        type="button"
                        size="sm"
                        disabled={draft.message.trim().length < 3}
                        onClick={() => void post(incident)}
                        className="rounded-xl bg-[var(--codiq-accent)] hover:bg-[var(--codiq-accent-hover)]"
                        data-testid="incident-update-submit"
                      >
                        {draft.status === "resolved" ? "حُلّ" : "سجّل"}
                      </Button>
                    </div>
                  ) : null}
                </li>
              );
            })}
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
