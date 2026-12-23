import { FormEvent, useEffect, useState } from "react";
import { ScrollText } from "lucide-react";
import { TextAreaField } from "@/components/ui/field";
import { label, SaveRow } from "./fields";
import { type Settings, SettingsCard, useSection } from "./kit";

export function PoliciesCard({
  settings,
  base,
  onSaved,
}: {
  settings: Settings;
  base: string;
  onSaved: (settings: Settings) => void;
}) {
  const [form, setForm] = useState({
    policyReturn: settings.policyReturn ?? "",
    policyDelivery: settings.policyDelivery ?? "",
    policyPrivacy: settings.policyPrivacy ?? "",
  });
  const { busy, error, save } = useSection(base, onSaved);
  useEffect(() => {
    setForm({
      policyReturn: settings.policyReturn ?? "",
      policyDelivery: settings.policyDelivery ?? "",
      policyPrivacy: settings.policyPrivacy ?? "",
    });
  }, [settings.policyReturn, settings.policyDelivery, settings.policyPrivacy]);
  return (
    <SettingsCard
      icon={ScrollText}
      title="السياسات"
      hint="سياساتك المكتوبة — لكل واحدة صفحتها في المتجر ورابطها في التذييل وصفحة الدفع. سياسات المنصة إلزامية دائماً؛ هذه تُضاف فوقها."
      testId="storefront-policies"
    >
      <form
        className="grid gap-4"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void save(form);
        }}
      >
        <label className={label}>
          سياسة الإرجاع والاستبدال
          <TextAreaField
            data-testid="policy-return"
            value={form.policyReturn}
            onChange={(event) =>
              setForm((current) => ({ ...current, policyReturn: event.target.value }))
            }
            maxLength={5000}
            className="min-h-28 resize-y leading-6"
            placeholder="مثال: الإرجاع خلال ٧ أيام بحالة المنتج الأصلية…"
          />
        </label>
        <label className={label}>
          سياسة التوصيل
          <TextAreaField
            value={form.policyDelivery}
            onChange={(event) =>
              setForm((current) => ({ ...current, policyDelivery: event.target.value }))
            }
            maxLength={5000}
            className="min-h-28 resize-y leading-6"
            placeholder="مثال: التوصيل خلال ٢–٤ أيام عمل داخل بغداد…"
          />
        </label>
        <label className={label}>
          سياسة الخصوصية
          <TextAreaField
            value={form.policyPrivacy}
            onChange={(event) =>
              setForm((current) => ({ ...current, policyPrivacy: event.target.value }))
            }
            maxLength={5000}
            className="min-h-28 resize-y leading-6"
          />
        </label>
        <SaveRow busy={busy} error={error} />
      </form>
    </SettingsCard>
  );
}
