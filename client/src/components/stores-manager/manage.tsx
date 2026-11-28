/**
 * The merchant's stores — manage. Split verbatim from StoresManager.tsx (review batch 7, ت-٣);
 * StoresManager.tsx re-exports what it always exported.
 */
import { useState, useCallback, useEffect, FormEvent } from "react";
import {
  CircleAlert,
  LoaderCircle,
  StoreIcon,
  Pencil,
  Check,
  Copy,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { type StoreSummary, apiJson, StatusPill } from "./shared";
import { StoreStatusPanel } from "./status";
import { StoreMaintenanceWindows } from "./windows";

export function StoreManagePanel({ storeSlug }: { storeSlug?: string }) {
  const [store, setStore] = useState<StoreSummary | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    if (!storeSlug) return;
    try {
      const payload = await apiJson<{ stores: StoreSummary[] }>("/api/merchant/stores");
      const current = payload.stores.find((row) => row.slug === storeSlug) ?? null;
      setStore(current);
      setName(current?.name ?? "");
      setFailure(current ? null : "متجر الجلسة غير موجود ضمن متاجرك.");
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "تعذر تحميل بيانات المتجر.");
    }
  }, [storeSlug]);
  useEffect(() => {
    void load();
  }, [load]);

  async function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!store) return;
    setSaving(true);
    setNotice(null);
    setFailure(null);
    try {
      const payload = await apiJson<{ store: StoreSummary }>(
        `/api/merchant/stores/${encodeURIComponent(store.slug)}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: name.trim() }),
        }
      );
      setStore(payload.store);
      setName(payload.store.name);
      setNotice("تم حفظ اسم المتجر الجديد.");
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "تعذر إعادة التسمية.");
    } finally {
      setSaving(false);
    }
  }

  async function copyLink() {
    if (!store) return;
    const url = `${window.location.origin}/store/${encodeURIComponent(store.slug)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setFailure("تعذر النسخ تلقائياً — انسخ الرابط يدوياً.");
    }
  }

  if (!storeSlug) {
    return (
      <div
        className="max-w-[640px] rounded-2xl border border-[#D6E5F7] bg-[var(--codiq-canvas)] px-4 py-3 text-sm leading-6 text-[#35577F]"
        dir="rtl"
      >
        اختر متجراً عبر مبدّل المتاجر أولاً لإدارة بياناته.
      </div>
    );
  }

  return (
    <div className="max-w-[640px] space-y-4" dir="rtl">
      {failure ? (
        <p className="flex items-center gap-2 rounded-2xl bg-[var(--codiq-danger-soft)] px-4 py-3 text-sm font-semibold text-[var(--codiq-danger)]">
          <CircleAlert className="h-4 w-4" /> {failure}
        </p>
      ) : null}
      {notice ? (
        <p className="rounded-2xl bg-[var(--codiq-success-soft)] px-4 py-3 text-sm font-semibold text-[var(--codiq-success)]">
          {notice}
        </p>
      ) : null}
      {store === null && !failure ? (
        <p className="text-sm text-[var(--codiq-text-muted)]">
          <LoaderCircle className="ml-1 inline h-4 w-4 animate-spin" /> جارٍ التحميل…
        </p>
      ) : null}
      {store ? (
        <div className="rounded-[26px] border border-[var(--codiq-surface)] bg-[var(--codiq-surface)] p-7 shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="grid h-11 w-11 place-items-center rounded-2xl bg-[var(--codiq-accent-soft)] text-[var(--codiq-accent)]">
                <StoreIcon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-lg font-bold text-[#263650]">{store.name}</p>
                <p className="text-xs text-[#8994A8]" dir="ltr">
                  {store.slug}
                </p>
              </div>
            </div>
            <StatusPill isActive={store.isActive} />
          </div>

          <form
            onSubmit={(event) => void rename(event)}
            className="mt-6 rounded-[20px] border border-[var(--codiq-border)] bg-[var(--codiq-surface-sunken)] p-4"
          >
            <label className="block text-xs font-bold text-[var(--codiq-text-secondary)]">
              اسم المتجر
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-2.5 text-sm outline-none focus:border-[var(--codiq-accent)] focus:ring-4 focus:ring-[var(--codiq-accent)]/10"
              />
            </label>
            <p className="mt-2 text-[11px] leading-5 text-[var(--codiq-text-muted)]">
              تُعاد التسمية فوراً؛ رابط المتجر (slug) هوية عامة ولا يتغير.
            </p>
            <Button
              type="submit"
              disabled={saving || name.trim() === store.name}
              className="mt-3 rounded-xl bg-[var(--codiq-accent)] hover:bg-[var(--codiq-accent-hover)]"
            >
              {saving ? (
                <LoaderCircle className="ml-2 h-4 w-4 animate-spin" />
              ) : (
                <Pencil className="ml-2 h-4 w-4" />
              )}
              حفظ الاسم
            </Button>
          </form>

          <div className="mt-4 rounded-[20px] border border-[var(--codiq-border)] bg-[var(--codiq-surface-sunken)] p-4">
            <p className="text-xs font-bold text-[var(--codiq-text-secondary)]">
              رابط المتجر العام
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code
                className="rounded-xl bg-[var(--codiq-surface)] px-3 py-2 text-sm font-semibold text-[var(--codiq-text)] shadow-sm"
                dir="ltr"
              >
                /store/{store.slug}
              </code>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void copyLink()}
                className="rounded-xl border-[#C9D9EE] text-[var(--codiq-accent)]"
              >
                {copied ? (
                  <Check className="ml-1 h-3.5 w-3.5" />
                ) : (
                  <Copy className="ml-1 h-3.5 w-3.5" />
                )}
                {copied ? "نُسخ" : "نسخ الرابط"}
              </Button>
              <a
                href={`/store/${encodeURIComponent(store.slug)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-bold text-[var(--codiq-accent)] hover:bg-[var(--codiq-neutral-soft)]"
              >
                <ExternalLink className="h-3.5 w-3.5" /> فتح
              </a>
            </div>
            <p className="mt-2 text-[11px] leading-5 text-[var(--codiq-text-muted)]">
              يُنسخ الرابط الكامل بنطاق المنصة الحالي. رمز QR للرابط مؤجل لدفعة لاحقة (يتطلب مكتبة
              توليد، والتزامنا الحالي أيقونات vector فقط).
            </p>
          </div>

          <StoreStatusPanel storeSlug={store.slug} />
          <StoreMaintenanceWindows storeSlug={store.slug} />
        </div>
      ) : null}
    </div>
  );
}
