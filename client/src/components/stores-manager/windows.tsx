/**
 * The merchant's stores — windows. Split verbatim from StoresManager.tsx (review batch 7, ت-٣);
 * StoresManager.tsx re-exports what it always exported.
 */
import { useState, useEffect } from "react";
import { Palmtree } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiJson } from "./shared";
import { STATUS_MESSAGE_MAX_LENGTH } from "./status";
import { fromBaghdadInput } from "@/lib/baghdad-time";
import { fetchAllPages } from "@/lib/paged-list";

/**
 * ق-250: the merchant's own scheduled maintenance. He names an hour (Baghdad),
 * the shop closes to shoppers with his sentence when it comes and reopens when
 * it passes — no one has to be awake for either. A window the platform placed
 * on his store is listed but not his to cancel.
 */
type StoreWindow = {
  id: string;
  phase: "upcoming" | "active" | "ended" | "cancelled";
  startsAtLocal: string;
  endsAtLocal: string;
  messageAr: string;
  createdByKind: string;
};

const WINDOW_PHASE_LABELS: Record<StoreWindow["phase"], string> = {
  upcoming: "قادمة",
  active: "جارية الآن",
  ended: "انتهت",
  cancelled: "أُلغيت",
};

export function StoreMaintenanceWindows({ storeSlug }: { storeSlug: string }) {
  const [windows, setWindows] = useState<StoreWindow[] | null>(null);
  const [form, setForm] = useState({ startsAt: "", endsAt: "", messageAr: "" });
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const path = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/maintenance-windows`;
  async function load() {
    try {
      // Review batch 7, ت-٤: the list is paged; a store's live windows are a handful — all pages.
      setWindows(await fetchAllPages<StoreWindow>(`${path}?live=true`, "windows"));
      setFailure(null);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "تعذر تحميل نوافذ الصيانة.");
    }
  }
  useEffect(() => {
    void load();
  }, [path]); // eslint-disable-line react-hooks/exhaustive-deps
  async function schedule() {
    setSaving(true);
    setFailure(null);
    setNotice(null);
    try {
      await apiJson<{ window: StoreWindow }>(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          startsAt: fromBaghdadInput(form.startsAt),
          endsAt: fromBaghdadInput(form.endsAt),
          messageAr: form.messageAr,
        }),
      });
      setNotice("سُجّلت نافذة الصيانة — يُغلق المتجر ويُفتح في موعديها من تلقاء نفسه.");
      setForm({ startsAt: "", endsAt: "", messageAr: "" });
      await load();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "تعذر تسجيل النافذة.");
    } finally {
      setSaving(false);
    }
  }
  async function cancel(id: string) {
    setFailure(null);
    setNotice(null);
    try {
      await apiJson<{ window: StoreWindow }>(`${path}/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      setNotice("أُلغيت النافذة.");
      await load();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "تعذر الإلغاء.");
    }
  }
  const canSchedule = Boolean(form.startsAt && form.endsAt && form.messageAr.trim().length >= 3);
  return (
    <div
      className="mt-4 rounded-[20px] border border-[var(--codiq-border)] bg-[var(--codiq-surface-sunken)] p-4"
      data-testid="store-maintenance-windows"
    >
      <p className="flex items-center gap-2 text-xs font-bold text-[var(--codiq-text-secondary)]">
        <Palmtree className="h-4 w-4 text-[var(--codiq-warning)]" /> صيانة مجدولة
      </p>
      <p className="mt-2 text-[11px] leading-5 text-[var(--codiq-text-muted)]">
        سمِّ ساعةً بتوقيت بغداد: يُغلق المتجر للزبائن برسالتك حين تأتي ويُفتح حين تمضي — لوحتك تعمل
        طوال الوقت.
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="block text-xs font-bold text-[var(--codiq-text-secondary)]">
          من
          <input
            type="datetime-local"
            data-testid="store-window-starts"
            value={form.startsAt}
            onChange={(event) => setForm({ ...form, startsAt: event.target.value })}
            className="mt-1.5 w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-2 text-sm text-[var(--codiq-text)] outline-none focus:border-[var(--codiq-accent)]"
          />
        </label>
        <label className="block text-xs font-bold text-[var(--codiq-text-secondary)]">
          إلى
          <input
            type="datetime-local"
            data-testid="store-window-ends"
            value={form.endsAt}
            onChange={(event) => setForm({ ...form, endsAt: event.target.value })}
            className="mt-1.5 w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-2 text-sm text-[var(--codiq-text)] outline-none focus:border-[var(--codiq-accent)]"
          />
        </label>
      </div>
      <label className="mt-3 block text-xs font-bold text-[var(--codiq-text-secondary)]">
        رسالتك للزبائن أثناء الصيانة
        <textarea
          data-testid="store-window-message"
          value={form.messageAr}
          maxLength={STATUS_MESSAGE_MAX_LENGTH}
          rows={2}
          onChange={(event) => setForm({ ...form, messageAr: event.target.value })}
          placeholder="مثال: نرتّب المخزن — نعود الساعة الرابعة فجراً"
          className="mt-1.5 w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-2 text-sm text-[var(--codiq-text)] outline-none focus:border-[var(--codiq-accent)]"
        />
      </label>
      <Button
        type="button"
        size="sm"
        disabled={saving || !canSchedule}
        data-testid="store-window-submit"
        onClick={() => void schedule()}
        className="mt-3 rounded-xl bg-[var(--codiq-accent)] hover:bg-[var(--codiq-accent-hover)]"
      >
        سجّل النافذة
      </Button>
      {windows && windows.length > 0 ? (
        <ul className="mt-3 divide-y divide-[var(--codiq-border)] rounded-xl border border-[var(--codiq-border)] bg-[var(--codiq-surface)]">
          {windows.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
              data-testid="store-window-row"
            >
              <span>
                <span
                  className={`ml-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${row.phase === "active" ? "bg-[var(--codiq-warning-soft)] text-[var(--codiq-warning)]" : "bg-[var(--codiq-accent-soft)] text-[var(--codiq-accent-on-soft)]"}`}
                >
                  {WINDOW_PHASE_LABELS[row.phase]}
                </span>{" "}
                <span dir="ltr">
                  {row.startsAtLocal} → {row.endsAtLocal}
                </span>{" "}
                · {row.messageAr}
                {row.createdByKind === "platform_owner" ||
                row.createdByKind === "platform_staff" ? (
                  <span className="mr-1 text-[var(--codiq-text-muted)]">(من المنصّة)</span>
                ) : null}
              </span>
              {row.createdByKind === "merchant" || row.createdByKind === "staff" ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-xl"
                  data-testid="store-window-cancel"
                  onClick={() => void cancel(row.id)}
                >
                  {row.phase === "active" ? "أنهِ الآن" : "إلغاء"}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {failure ? (
        <p className="mt-2 text-[11px] font-bold text-[var(--codiq-danger)]">{failure}</p>
      ) : null}
      {notice && !failure ? (
        <p
          data-testid="store-window-notice"
          className="mt-2 text-[11px] font-bold text-[var(--codiq-success)]"
        >
          {notice}
        </p>
      ) : null}
    </div>
  );
}
