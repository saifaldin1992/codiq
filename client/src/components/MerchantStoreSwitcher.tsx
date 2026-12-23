import { ChevronDown, LoaderCircle, Plus, RotateCcw, StoreIcon } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { apiJson, createStore, type StoreSummary } from "./stores-manager/shared";
import { IconTile } from "@/components/ui/icon-tile";
import { TextField } from "@/components/ui/field";
import { Button } from "@/components/ui/button";

export function MerchantStoreSwitcher({
  activeStoreSlug,
  navigate,
}: {
  activeStoreSlug?: string;
  navigate: (path: string) => void;
}) {
  const [stores, setStores] = useState<StoreSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingError, setLoadingError] = useState<string | null>(null);
  // P27-21 (ع-6): sign-in sends a merchant who owns more than one store to his
  // dashboard with `?stores=switch`, and the SERVER has been returning that
  // parameter since the batch shipped — while nothing here read it, so the
  // switcher stayed shut and the promise was untrue in the code and in its own
  // commit message. It opens on that signal now.
  const openedByLink =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("stores") === "switch";
  const [open, setOpen] = useState(openedByLink);
  const [formOpen, setFormOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const activeStore = useMemo(
    () => stores.find((store) => store.slug === activeStoreSlug),
    [activeStoreSlug, stores]
  );

  const loadStores = async () => {
    setLoading(true);
    setLoadingError(null);
    try {
      const payload = await apiJson<{ stores: StoreSummary[] }>("/api/merchant/stores");
      setStores(payload.stores);
    } catch (error) {
      setLoadingError(error instanceof Error ? error.message : "تعذر تحميل متاجرك.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Switching stores closes the panel — but arriving WITH the signal must not,
    // or the mount would immediately undo what the link asked for.
    if (!openedByLink) setOpen(false);
    setFormOpen(false);
    setFormError(null);
    void loadStores();
  }, [activeStoreSlug]); // eslint-disable-line react-hooks/exhaustive-deps

  const switchStore = async (store: StoreSummary) => {
    if (store.slug === activeStoreSlug || busySlug) return;
    setBusySlug(store.slug);
    setStatus(null);
    setFormError(null);
    try {
      const payload = await apiJson<{ redirectTo: string }>("/api/merchant/stores/switch", {
        method: "POST",
        body: JSON.stringify({ storeSlug: store.slug }),
      });
      setStatus(`تم التبديل إلى ${store.name}.`);
      navigate(payload.redirectTo);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "تعذر تبديل المتجر.");
    } finally {
      setBusySlug(null);
    }
  };

  const submitStore = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const payload = await createStore(name, slug);
      setStatus(`تم إنشاء ${payload.store.name} وتجهيزه بنجاح.`);
      navigate(payload.redirectTo);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "تعذر إنشاء المتجر.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="mt-4 rounded-[18px] border border-codiq-border bg-codiq-surface-sunken p-1.5"
      aria-label="مبدّل المتاجر"
    >
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-2.5 rounded-[13px] bg-codiq-surface px-3 py-2.5 text-right shadow-sm"
        aria-label="فتح مبدّل المتاجر"
        aria-expanded={open}
        aria-controls="merchant-store-switcher-panel"
      >
        <IconTile icon={StoreIcon} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-bold text-codiq-text">
            {loading ? "جارٍ تحميل المتاجر…" : (activeStore?.name ?? "متجر الجلسة الحالي")}
          </span>
          <span className="block pt-0.5 text-[10px] text-codiq-text-muted">
            {activeStore?.slug ?? activeStoreSlug ?? "سياق التاجر"}
          </span>
        </span>
        {loading ? (
          <LoaderCircle className="h-4 w-4 animate-spin text-codiq-accent" />
        ) : (
          <ChevronDown
            className={`h-4 w-4 text-codiq-text-muted transition-transform ${open ? "rotate-180" : ""}`}
          />
        )}
      </button>

      {open ? (
        <div
          id="merchant-store-switcher-panel"
          className="mt-1.5 rounded-[13px] bg-codiq-surface p-2 shadow-sm"
          role="region"
          aria-label="خيارات المتاجر"
        >
          {loadingError ? (
            <div
              className="rounded-xl border border-codiq-danger-border bg-codiq-danger-soft p-3 text-xs leading-5 text-codiq-danger-hover"
              role="alert"
            >
              {loadingError}
              <Button
                variant="text"
                type="button"
                onClick={() => void loadStores()}
                className="mt-2 underline"
              >
                <RotateCcw className="h-3 w-3" />
                إعادة المحاولة
              </Button>
            </div>
          ) : null}
          {!loading && !loadingError ? (
            <div className="space-y-1" aria-label="قائمة المتاجر">
              {stores.map((store) => {
                const isCurrent = store.slug === activeStoreSlug;
                const isBusy = busySlug === store.slug;
                return (
                  <button
                    key={store.id}
                    type="button"
                    data-store-switch-option={store.slug}
                    disabled={isCurrent || Boolean(busySlug)}
                    onClick={() => void switchStore(store)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-right text-xs transition-colors ${isCurrent ? "bg-codiq-accent-soft text-codiq-accent-hover" : "text-codiq-text-secondary hover:bg-codiq-canvas disabled:opacity-60"}`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-bold">{store.name}</span>
                      <span className="mt-0.5 block truncate text-[10px] opacity-75">
                        {store.slug}
                      </span>
                    </span>
                    <span className="shrink-0 text-[10px] font-bold">
                      {isBusy ? "جارٍ التبديل…" : isCurrent ? "الحالي" : "تبديل"}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => {
              setFormOpen((value) => !value);
              setFormError(null);
            }}
            className="mt-2 flex w-full items-center gap-2 rounded-xl border border-dashed border-codiq-border-strong px-3 py-2.5 text-right text-xs font-bold text-codiq-accent hover:bg-codiq-canvas"
          >
            <Plus className="h-4 w-4" />
            إنشاء متجر جديد
          </button>
          {formOpen ? (
            <form
              onSubmit={(event) => void submitStore(event)}
              className="mt-2 space-y-2 rounded-xl bg-codiq-surface-sunken p-3"
              noValidate
            >
              <label className="block text-[11px] font-bold text-codiq-text-secondary">
                اسم المتجر
                <TextField
                  name="storeName"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  fieldSize="sm"
                  className="mt-1"
                  autoComplete="off"
                />
              </label>
              <label className="block text-[11px] font-bold text-codiq-text-secondary">
                رابط المتجر
                <TextField
                  name="storeSlug"
                  dir="ltr"
                  value={slug}
                  onChange={(event) => setSlug(event.target.value)}
                  placeholder="my-store"
                  fieldSize="sm"
                  className="mt-1 text-left"
                  autoComplete="off"
                />
              </label>
              <p className="text-[10px] leading-5 text-codiq-text-muted">
                أحرف إنجليزية صغيرة وأرقام وشرطات، من 3 إلى 50 حرفاً.
              </p>
              {formError ? (
                <p
                  role="alert"
                  className="rounded-lg bg-codiq-danger-soft px-2.5 py-2 text-[11px] leading-5 text-codiq-danger-hover"
                >
                  {formError}
                </p>
              ) : null}
              <Button size="xs" type="submit" disabled={submitting} className="w-full">
                {submitting ? "جارٍ إنشاء المتجر…" : "إنشاء المتجر"}
              </Button>
            </form>
          ) : null}
          {status ? (
            <p
              role="status"
              className="mt-2 rounded-lg bg-codiq-success-soft px-2.5 py-2 text-[11px] text-codiq-success"
            >
              {status}
            </p>
          ) : null}
          {!formOpen && formError ? (
            <p
              role="alert"
              className="mt-2 rounded-lg bg-codiq-danger-soft px-2.5 py-2 text-[11px] text-codiq-danger-hover"
            >
              {formError}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
