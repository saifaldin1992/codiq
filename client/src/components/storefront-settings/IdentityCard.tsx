import { FormEvent, useEffect, useState } from "react";
import { Store } from "lucide-react";
import { LookMoved } from "@/components/store-look/LookMoved";
import { TextField } from "@/components/ui/field";
import { label, SaveRow } from "./fields";
import { type Settings, SettingsCard, useSection } from "./kit";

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
  const { busy, error, save } = useSection(base, onSaved);
  useEffect(() => {
    setName(settings.name);
    setHeadline(settings.headline ?? "");
    setSubline(settings.subline ?? "");
  }, [settings.name, settings.headline, settings.subline]);
  return (
    <SettingsCard
      icon={Store}
      title="اسم المتجر وترحيبه"
      hint="الاسم في رأس كل صفحة، والعنوان الذي يستقبل الزبون في الرئيسية."
      testId="storefront-identity"
    >
      <LookMoved storeSlug={settings.storeSlug} words="store" />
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
