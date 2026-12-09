/**
 * The merchant's stores — list. Split verbatim from StoresManager.tsx (review batch 7, ت-٣);
 * StoresManager.tsx re-exports what it always exported.
 */
import { useState, useCallback, useEffect, useMemo, FormEvent } from "react";
import { StoreIcon, RefreshCw, Plus, CircleAlert, LoaderCircle, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type StoreSummary, apiJson, StatusPill, slugPattern } from "./shared";

export function StoresList({
  activeStoreSlug,
  navigate,
}: {
  activeStoreSlug?: string;
  navigate: (path: string) => void;
}) {
  const [stores, setStores] = useState<StoreSummary[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");

  const load = useCallback(async () => {
    try {
      const payload = await apiJson<{ stores: StoreSummary[] }>("/api/merchant/stores");
      setStores(payload.stores);
      setFailure(null);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "تعذر تحميل المتاجر.");
      setStores(null);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!stores) return [];
    if (statusFilter === "active") return stores.filter((store) => store.isActive);
    if (statusFilter === "inactive") return stores.filter((store) => !store.isActive);
    return stores;
  }, [stores, statusFilter]);

  const chips = [
    { value: "all" as const, label: "الكل" },
    { value: "active" as const, label: "النشطة" },
    { value: "inactive" as const, label: "المعطّلة" },
  ];

  return (
    <div className="max-w-[860px] space-y-4" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-xs font-bold tracking-wide text-[var(--codiq-accent)]">
          <StoreIcon className="h-4 w-4" /> متاجرك — حالة كل متجر وفلاتر داخل الصفحة
        </p>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void load()}
            className="rounded-xl text-[var(--codiq-text-secondary)]"
          >
            <RefreshCw className="ml-1 h-4 w-4" /> تحديث
          </Button>
          <Button
            size="sm"
            onClick={() => navigate("/merchant/dashboard/stores/create")}
            className="rounded-xl bg-[var(--codiq-accent)] hover:bg-[var(--codiq-accent-hover)]"
          >
            <Plus className="ml-1 h-4 w-4" /> إنشاء متجر
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="تصفية حسب الحالة">
        {chips.map((chip) => (
          <button
            key={chip.value}
            type="button"
            onClick={() => setStatusFilter(chip.value)}
            className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${statusFilter === chip.value ? "bg-[var(--codiq-accent)] text-white shadow-sm" : "bg-[var(--codiq-neutral-soft)] text-[var(--codiq-text-muted)] hover:bg-[var(--codiq-accent-soft)] hover:text-[var(--codiq-accent-hover)]"}`}
          >
            {chip.label}
          </button>
        ))}
      </div>
      {failure ? (
        <p className="flex items-center gap-2 rounded-2xl bg-[var(--codiq-danger-soft)] px-4 py-3 text-sm font-semibold text-[var(--codiq-danger)]">
          <CircleAlert className="h-4 w-4" /> {failure}
        </p>
      ) : null}
      {stores === null && !failure ? (
        <p className="text-sm text-[var(--codiq-text-muted)]">
          <LoaderCircle className="ml-1 inline h-4 w-4 animate-spin" /> جارٍ التحميل…
        </p>
      ) : null}
      {stores !== null && filtered.length === 0 ? (
        <p className="rounded-2xl bg-[var(--codiq-surface)] px-4 py-6 text-center text-sm text-[var(--codiq-text-muted)] shadow-sm">
          لا توجد متاجر ضمن هذا الفلتر.
        </p>
      ) : null}
      <div className="space-y-2">
        {filtered.map((store) => (
          <div
            key={store.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--codiq-border)] bg-[var(--codiq-surface)] px-4 py-3 shadow-sm"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-sm font-bold text-[var(--codiq-text)]">{store.name}</p>
                <StatusPill isActive={store.isActive} />
                {store.slug === activeStoreSlug ? (
                  <span className="rounded-full bg-[var(--codiq-accent-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--codiq-accent-hover)]">
                    متجر الجلسة
                  </span>
                ) : null}
              </div>
              <p className="mt-1 truncate text-xs text-[var(--codiq-text-muted)]" dir="ltr">
                /store/{store.slug}
              </p>
            </div>
            {store.slug === activeStoreSlug ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  navigate(
                    `/merchant/stores/${encodeURIComponent(store.slug)}/dashboard/stores/manage`
                  )
                }
                className="rounded-xl border-[var(--codiq-border-strong)] text-[var(--codiq-accent)]"
              >
                <Pencil className="ml-1 h-3.5 w-3.5" /> إدارة المتجر
              </Button>
            ) : (
              <span className="text-[11px] font-semibold text-[var(--codiq-text-muted)]">
                بدّل إليه من مبدّل المتاجر لإدارته
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function StoreCreateForm({ navigate }: { navigate: (path: string) => void }) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function createStore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const trimmedName = name.trim();
    if (trimmedName.length < 2) return setFormError("أدخل اسم متجر مكوناً من حرفين على الأقل.");
    if (!slugPattern.test(slug))
      return setFormError("استخدم أحرفاً إنجليزية صغيرة وأرقاماً وشرطات فقط في رابط المتجر.");
    setSubmitting(true);
    try {
      const payload = await apiJson<{ redirectTo: string; store: StoreSummary }>(
        "/api/merchant/stores",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: trimmedName, slug }),
        }
      );
      navigate(payload.redirectTo);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "تعذر إنشاء المتجر.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="max-w-[640px] rounded-[26px] border border-[var(--codiq-surface)] bg-[var(--codiq-surface)] p-7 shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-9"
      dir="rtl"
    >
      <p className="mb-2 text-xs font-bold tracking-wide text-[var(--codiq-accent)]">
        متجر جديد ضمن حدود خطتك
      </p>
      <h2 className="mb-1 text-xl font-bold text-[var(--codiq-text)]">إنشاء متجر</h2>
      <p className="mb-5 text-sm leading-6 text-[var(--codiq-text-muted)]">
        ينشأ المتجر بأساساته كاملة (رابط عام، توصيل، إشعارات) وتنتقل جلستك إليه فوراً.
      </p>
      <form onSubmit={(event) => void createStore(event)} className="space-y-4" noValidate>
        <label className="block text-xs font-bold text-[var(--codiq-text-secondary)]">
          اسم المتجر
          <input
            name="storeName"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="mt-1.5 w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-2.5 text-sm outline-none focus:border-[var(--codiq-accent)] focus:ring-4 focus:ring-[var(--codiq-accent)]/10"
            autoComplete="off"
          />
        </label>
        <label className="block text-xs font-bold text-[var(--codiq-text-secondary)]">
          رابط المتجر
          <input
            name="storeSlug"
            dir="ltr"
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            placeholder="my-store"
            className="mt-1.5 w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-2.5 text-left text-sm outline-none focus:border-[var(--codiq-accent)] focus:ring-4 focus:ring-[var(--codiq-accent)]/10"
            autoComplete="off"
          />
        </label>
        <p className="text-[11px] leading-5 text-[var(--codiq-text-muted)]">
          أحرف إنجليزية صغيرة وأرقام وشرطات، من 3 إلى 50 حرفاً. الرابط هوية عامة ولا يتغير لاحقاً.
        </p>
        {formError ? (
          <p
            role="alert"
            className="rounded-xl bg-[var(--codiq-danger-soft)] px-3 py-2.5 text-xs leading-5 text-[var(--codiq-danger-hover)]"
          >
            {formError}
          </p>
        ) : null}
        <Button
          type="submit"
          disabled={submitting}
          className="rounded-xl bg-[var(--codiq-accent)] px-5 hover:bg-[var(--codiq-accent-hover)]"
        >
          {submitting ? (
            <LoaderCircle className="ml-2 h-4 w-4 animate-spin" />
          ) : (
            <Plus className="ml-2 h-4 w-4" />
          )}
          إنشاء المتجر
        </Button>
      </form>
    </div>
  );
}
