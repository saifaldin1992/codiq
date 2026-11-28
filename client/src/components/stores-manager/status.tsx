/**
 * The merchant's stores — status. Split verbatim from StoresManager.tsx (review batch 7, ت-٣);
 * StoresManager.tsx re-exports what it always exported.
 */
import { useState, useCallback, useEffect } from "react";
import { Palmtree, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiJson } from "./shared";
import { fromBaghdadInput, toBaghdadInput } from "@/lib/baghdad-time";

/**
 * ق-249 (المرحلة 29) — «حالة المتجر»: the MD-1 vacation switch grew into the
 * store's ONE named status. Four the merchant may choose: active; paused (the
 * old vacation — browsing open, checkout refused with 422 STORE_ON_VACATION
 * and his message as a banner); maintenance (closed to shoppers, this
 * dashboard stays, the shell shows his sentence and an optional return time);
 * closed. «suspended» is the platform's word and never appears here.
 */
export const STATUS_MESSAGE_MAX_LENGTH = 500;

type StoreStatus = "active" | "paused" | "maintenance" | "suspended" | "closed";

const STATUS_OPTIONS: {
  value: Exclude<StoreStatus, "suspended">;
  label: string;
  detail: string;
}[] = [
  { value: "active", label: "نشط", detail: "يتصفّح الزبائن ويطلبون." },
  { value: "paused", label: "إجازة", detail: "التصفّح مفتوح، والطلبات الجديدة موقوفة برسالتك." },
  { value: "maintenance", label: "صيانة", detail: "المتجر مغلق للزبائن مؤقّتاً؛ لوحتك تعمل." },
  { value: "closed", label: "مغلق", detail: "المتجر يختفي من الزبائن حتى تعيد فتحه." },
];

export function StoreStatusPanel({ storeSlug }: { storeSlug: string }) {
  const [status, setStatus] = useState<StoreStatus>("active");
  const [message, setMessage] = useState("");
  const [until, setUntil] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const path = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/status`;
  type StatusPayload = {
    status: StoreStatus;
    message: string | null;
    maintenanceUntil: string | null;
  };

  const load = useCallback(async () => {
    try {
      const payload = await apiJson<StatusPayload>(path);
      setStatus(payload.status);
      setMessage(payload.message ?? "");
      // Review batch 7, ت-١: read back AS BAGHDAD — a UTC slice saved again as local time moved
      // the return three hours earlier on every save.
      setUntil(toBaghdadInput(payload.maintenanceUntil));
      setFailure(null);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "تعذر تحميل حالة المتجر.");
    } finally {
      setLoaded(true);
    }
  }, [path]);
  useEffect(() => {
    void load();
  }, [load]);

  async function save(next: Exclude<StoreStatus, "suspended">) {
    setSaving(true);
    setNotice(null);
    try {
      const body: Record<string, unknown> = { status: next, message: message.trim() || null };
      if (next === "maintenance" && until) body.maintenanceUntil = fromBaghdadInput(until);
      const payload = await apiJson<StatusPayload>(path, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      setStatus(payload.status);
      setMessage(payload.message ?? "");
      setFailure(null);
      setNotice(
        STATUS_OPTIONS.find((option) => option.value === payload.status)?.detail ?? "حُفظت الحالة."
      );
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "تعذر حفظ حالة المتجر.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="mt-4 rounded-[20px] border border-[var(--codiq-border)] bg-[var(--codiq-surface-sunken)] p-4"
      data-testid="store-status-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-xs font-bold text-[var(--codiq-text-secondary)]">
          <Palmtree className="h-4 w-4 text-[var(--codiq-warning)]" /> حالة المتجر
        </p>
        <span
          className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${status === "active" ? "bg-[var(--codiq-success-soft)] text-[var(--codiq-success)]" : "bg-[var(--codiq-warning-soft)] text-[var(--codiq-warning)]"}`}
          data-testid="store-status-badge"
        >
          {status === "suspended"
            ? "موقوف من المنصّة"
            : STATUS_OPTIONS.find((option) => option.value === status)?.label}
        </span>
      </div>
      {status === "suspended" ? (
        <p className="mt-2 text-[11px] leading-5 text-[var(--codiq-danger)]">
          أوقفت المنصّة هذا المتجر — تواصل مع الدعم لرفع الإيقاف.
        </p>
      ) : (
        <>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {STATUS_OPTIONS.map((option) => (
              <label
                key={option.value}
                className={`flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2 ${status === option.value ? "border-[var(--codiq-accent)] bg-[var(--codiq-accent-soft)]" : "border-[var(--codiq-border)]"}`}
              >
                <input
                  type="radio"
                  name="store-status"
                  value={option.value}
                  checked={status === option.value}
                  disabled={!loaded || saving}
                  onChange={() => setStatus(option.value)}
                  className="mt-1"
                  data-testid={`store-status-${option.value}`}
                />
                <span>
                  <span className="block text-xs font-bold text-[var(--codiq-text)]">
                    {option.label}
                  </span>
                  <span className="block text-[11px] leading-5 text-[var(--codiq-text-muted)]">
                    {option.detail}
                  </span>
                </span>
              </label>
            ))}
          </div>
          <label className="mt-3 block text-xs font-bold text-[var(--codiq-text-secondary)]">
            رسالتك للزبائن (تظهر في الإجازة والصيانة)
            <textarea
              data-testid="store-status-message"
              value={message}
              maxLength={STATUS_MESSAGE_MAX_LENGTH}
              rows={2}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="مثال: نعود بعد العيد — طلباتكم تصلنا وننفّذها حال العودة."
              className="mt-1.5 w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-2 text-sm font-normal text-[var(--codiq-text)] outline-none focus:border-[var(--codiq-accent)]"
            />
          </label>
          {status === "maintenance" ? (
            <label className="mt-3 block text-xs font-bold text-[var(--codiq-text-secondary)]">
              موعد العودة (اختياريّ)
              <input
                type="datetime-local"
                data-testid="store-status-until"
                value={until}
                onChange={(event) => setUntil(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-2 text-sm font-normal text-[var(--codiq-text)] outline-none focus:border-[var(--codiq-accent)]"
              />
            </label>
          ) : null}
          <Button
            type="button"
            size="sm"
            disabled={!loaded || saving}
            data-testid="store-status-save"
            onClick={() => void save(status as Exclude<StoreStatus, "suspended">)}
            className="mt-3 rounded-xl bg-[var(--codiq-accent)] hover:bg-[var(--codiq-accent-hover)]"
          >
            {saving ? <LoaderCircle className="ml-1 h-4 w-4 animate-spin" /> : null}حفظ الحالة
          </Button>
        </>
      )}
      {failure ? (
        <p className="mt-2 text-[11px] font-bold text-[var(--codiq-danger)]">{failure}</p>
      ) : null}
      {notice && !failure ? (
        <p
          data-testid="store-status-notice"
          className="mt-2 text-[11px] font-bold text-[var(--codiq-success)]"
        >
          {notice}
        </p>
      ) : null}
    </div>
  );
}
