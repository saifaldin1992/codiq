import { FormEvent, useEffect, useState } from "react";
import { Phone } from "lucide-react";
import { TextField } from "@/components/ui/field";
import { label, SaveRow } from "./fields";
import { type Settings, SettingsCard, useSection } from "./kit";

export function ContactCard({
  settings,
  base,
  onSaved,
}: {
  settings: Settings;
  base: string;
  onSaved: (settings: Settings) => void;
}) {
  const [form, setForm] = useState({
    supportEmail: settings.supportEmail ?? "",
    supportPhone: settings.supportPhone ?? "",
    supportWhatsapp: settings.supportWhatsapp ?? "",
    addressLine: settings.addressLine ?? "",
    city: settings.city ?? "",
  });
  const { busy, error, save } = useSection(base, onSaved);
  useEffect(() => {
    setForm({
      supportEmail: settings.supportEmail ?? "",
      supportPhone: settings.supportPhone ?? "",
      supportWhatsapp: settings.supportWhatsapp ?? "",
      addressLine: settings.addressLine ?? "",
      city: settings.city ?? "",
    });
  }, [
    settings.supportEmail,
    settings.supportPhone,
    settings.supportWhatsapp,
    settings.addressLine,
    settings.city,
  ]);
  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));
  return (
    <SettingsCard
      icon={Phone}
      title="التواصل"
      hint="يظهر في تذييل المتجر وصفحة الدفع. بريد الدعم يصير أيضاً عنوان الرد على رسائل الطلبات التي تصل زبائنك."
      testId="storefront-contact"
    >
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void save(form);
        }}
      >
        <label className={label}>
          واتساب
          <TextField
            data-testid="contact-whatsapp"
            value={form.supportWhatsapp}
            onChange={set("supportWhatsapp")}
            inputMode="tel"
            dir="ltr"
            placeholder="07XXXXXXXXX"
          />
        </label>
        <label className={label}>
          هاتف الدعم
          <TextField
            data-testid="contact-phone"
            value={form.supportPhone}
            onChange={set("supportPhone")}
            inputMode="tel"
            dir="ltr"
            placeholder="07XXXXXXXXX"
          />
        </label>
        <label className={label}>
          بريد الدعم
          <TextField
            data-testid="contact-email"
            value={form.supportEmail}
            onChange={set("supportEmail")}
            type="email"
            dir="ltr"
          />
        </label>
        <label className={label}>
          المدينة
          <TextField value={form.city} onChange={set("city")} maxLength={60} />
        </label>
        <label className={`${label} sm:col-span-2`}>
          العنوان
          <TextField
            value={form.addressLine}
            onChange={set("addressLine")}
            maxLength={200}
            placeholder="الشارع، المنطقة، أقرب نقطة دالة"
          />
        </label>
        <div className="sm:col-span-2">
          <SaveRow busy={busy} error={error} />
        </div>
      </form>
    </SettingsCard>
  );
}
