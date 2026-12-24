import { type FormEvent } from "react";
import { FileText, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TextAreaField, TextField } from "@/components/ui/field";
import { useTyped } from "@/lib/use-typed";
import { label, SaveRow } from "./fields";
import { type CustomPage, type Settings, SettingsCard, useSection } from "./kit";
import { t } from "@/i18n";

/**
 * ق-211 — «صفحات المتجر»: the rest of «روابط مهمة».
 *
 * The three policies above are named by the checkout screen and stay fixed. These are the
 * merchant's own: «من نحن», «اتفاقية المستخدم», an article about what he sells. The whole list
 * is saved at once, because it is what the footer draws; the slug is the address, latin, stable.
 */
export function PagesCard({
  settings,
  base,
  onSaved,
}: {
  settings: Settings;
  base: string;
  onSaved: (settings: Settings) => void;
}) {
  const [pages, setPages] = useTyped<CustomPage[]>(settings.customPages ?? []);
  const { busy, error, save } = useSection(base, onSaved);
  const set = (index: number, patch: Partial<CustomPage>) =>
    setPages((current) => current.map((page, at) => (at === index ? { ...page, ...patch } : page)));
  return (
    <SettingsCard
      icon={FileText}
      title="صفحات المتجر"
      hint="صفحاتك النصية — «من نحن»، «اتفاقية المستخدم»، أو أي صفحة يحتاجها متجرك. تظهر روابطها في «روابط مهمة» بتذييل المتجر، حتى ست صفحات."
      testId="storefront-pages"
    >
      <form
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void save({
            customPages: pages.map((page) => ({
              slug: page.slug.trim().toLowerCase(),
              title: page.title.trim(),
              body: page.body.trim(),
            })),
          });
        }}
      >
        {pages.length === 0 ? (
          <p className="rounded-2xl bg-codiq-surface-sunken p-4 text-xs leading-6 text-codiq-text-muted">
            لا صفحات بعد. «من نحن» أول ما يبحث عنه زبون جديد.
          </p>
        ) : null}
        <ul className="space-y-3">
          {pages.map((page, index) => (
            <li
              key={index}
              data-testid="custom-page-row"
              className="space-y-2 rounded-2xl border border-codiq-border p-3"
            >
              <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <label className={label}>
                  عنوان الصفحة
                  <TextField
                    value={page.title}
                    onChange={(event) => set(index, { title: event.target.value })}
                    maxLength={80}
                    placeholder="من نحن"
                  />
                </label>
                <label className={label}>
                  رابطها <span className="font-semibold text-codiq-text-muted">(إنجليزي)</span>
                  <TextField
                    value={page.slug}
                    onChange={(event) => set(index, { slug: event.target.value })}
                    dir="ltr"
                    maxLength={40}
                    placeholder="about-us"
                  />
                </label>
                <div className="flex items-end">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-9 text-xs text-codiq-danger"
                    onClick={() => setPages((current) => current.filter((_, at) => at !== index))}
                  >
                    <Trash2 className="ml-1 h-4 w-4" />
                    حذف
                  </Button>
                </div>
              </div>
              <label className={label}>
                النص
                <TextAreaField
                  value={page.body}
                  onChange={(event) => set(index, { body: event.target.value })}
                  maxLength={20000}
                  className="min-h-28 resize-y leading-6"
                  placeholder="اكتب صفحتك هنا. سطر فارغ يبدأ فقرة جديدة."
                />
              </label>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            data-testid="add-custom-page"
            disabled={pages.length >= 6}
            className="h-9 text-xs"
            onClick={() => setPages((current) => [...current, { slug: "", title: "", body: "" }])}
          >
            <Plus className="ml-1 h-4 w-4" />
            أضف صفحة
          </Button>
          <span className="text-[11px] text-codiq-text-muted">
            {t("count.of", { n: pages.length, max: 6 })}
          </span>
        </div>
        <SaveRow busy={busy} error={error} labelText="حفظ الصفحات" />
      </form>
    </SettingsCard>
  );
}
