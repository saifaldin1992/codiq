import { FormEvent, useEffect, useState } from "react";
import { Palette, ShoppingBag, Trash2, Upload } from "lucide-react";
import { askFirst } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { label, SaveRow } from "./fields";
import { call, type Settings, SettingsCard, useSection } from "./kit";

export function IdentityCard({
  settings,
  base,
  onSaved,
}: {
  settings: Settings;
  base: string;
  onSaved: (settings: Settings) => void;
}) {
  const [name, setName] = useState(settings.name);
  const [headline, setHeadline] = useState(settings.headline ?? "");
  const [subline, setSubline] = useState(settings.subline ?? "");
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const { busy, error, save } = useSection(base, onSaved);
  useEffect(() => {
    setName(settings.name);
    setHeadline(settings.headline ?? "");
    setSubline(settings.subline ?? "");
  }, [settings.name, settings.headline, settings.subline]);
  async function uploadLogo(file: File | undefined) {
    if (!file) return;
    setLogoBusy(true);
    setLogoError(null);
    try {
      const form = new FormData();
      form.append("image", file);
      const result = await call<{ storefront: Settings }>(
        `/api/merchant/stores/${encodeURIComponent(settings.storeSlug)}/storefront/logo`,
        { method: "POST", body: form }
      );
      onSaved(result.storefront);
    } catch (caught) {
      setLogoError(caught instanceof Error ? caught.message : "تعذر رفع الشعار.");
    } finally {
      setLogoBusy(false);
    }
  }
  async function removeLogo() {
    if (!(await askFirst("storeLogo"))) return;
    setLogoBusy(true);
    setLogoError(null);
    try {
      const result = await call<{ storefront: Settings }>(
        `/api/merchant/stores/${encodeURIComponent(settings.storeSlug)}/storefront/logo`,
        { method: "DELETE" }
      );
      onSaved(result.storefront);
    } catch (caught) {
      setLogoError(caught instanceof Error ? caught.message : "تعذر حذف الشعار.");
    } finally {
      setLogoBusy(false);
    }
  }
  return (
    <SettingsCard
      icon={Palette}
      title="الهوية"
      hint="اسم المتجر وشعاره في رأس كل صفحة، والعنوان الذي يستقبل الزبون تحت الصور الكبيرة."
      testId="storefront-identity"
    >
      <div className="flex flex-wrap items-center gap-4">
        <div className="grid h-20 w-20 place-items-center overflow-hidden rounded-2xl border border-codiq-border bg-codiq-canvas">
          {settings.logo ? (
            <img
              loading="lazy"
              src={settings.logo.url}
              alt="شعار المتجر"
              className="h-full w-full object-cover"
            />
          ) : (
            <ShoppingBag className="h-7 w-7 text-codiq-text-muted" />
          )}
        </div>
        <div className="space-y-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-codiq-border bg-codiq-surface px-3 py-2 text-xs font-bold text-codiq-text-secondary hover:border-codiq-accent">
            <Upload className="h-4 w-4" />
            {logoBusy ? "جارٍ الرفع…" : settings.logo ? "استبدال الشعار" : "رفع شعار"}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              data-testid="logo-input"
              disabled={logoBusy}
              onChange={(event) => {
                void uploadLogo(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
          {settings.logo ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={logoBusy}
              className="text-codiq-danger"
              onClick={() => void removeLogo()}
            >
              <Trash2 className="ml-1 h-4 w-4" />
              حذف الشعار
            </Button>
          ) : null}
          <p className="text-[11px] text-codiq-text-muted">
            PNG أو JPEG أو WebP، حتى 5 ميغابايت. يُحسب على مساحة الصور في باقتك.
          </p>
          {logoError ? (
            <p role="alert" className="text-xs font-bold text-codiq-danger">
              {logoError}
            </p>
          ) : null}
        </div>
      </div>
      <form
        className="mt-5 grid gap-4 sm:grid-cols-2"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void save({ name: name.trim(), headline, subline });
        }}
      >
        <label className={label}>
          اسم المتجر
          <TextField
            data-testid="storefront-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            minLength={2}
            maxLength={80}
            required
          />
        </label>
        <label className={label}>
          عنوان الترحيب <span className="font-semibold text-codiq-text-muted">(اختياري)</span>
          <TextField
            data-testid="storefront-headline"
            value={headline}
            onChange={(event) => setHeadline(event.target.value)}
            maxLength={120}
            placeholder="مثال: عطور أصلية تصل بابك"
          />
        </label>
        <label className={`${label} sm:col-span-2`}>
          سطر تحت العنوان <span className="font-semibold text-codiq-text-muted">(اختياري)</span>
          <TextField
            value={subline}
            onChange={(event) => setSubline(event.target.value)}
            maxLength={300}
            placeholder="مثال: توصيل لكل العراق — الدفع عند الاستلام"
          />
        </label>
        <div className="sm:col-span-2">
          <SaveRow busy={busy} error={error} />
        </div>
      </form>
    </SettingsCard>
  );
}
