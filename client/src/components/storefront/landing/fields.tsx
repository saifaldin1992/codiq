/** The boxes of the order form on the product page (ق-465), one that is switched off left out. */
import { useStorefront } from "@/components/StorefrontProvider";
import { t } from "@/i18n";
import { AreasProblem } from "../areas-problem";
import type { DeliveryAreas } from "../use-delivery-areas";
import type { LandingForm } from "./api";

const FIELD =
  "w-full rounded-xl border border-[var(--storefront-border)] bg-[var(--storefront-canvas)] px-3.5 py-2.5 text-sm";

function Field({ name, draft, set, ...rest }: FieldProps) {
  return (
    <label className="block text-right">
      <span className="mb-1 block text-xs font-bold text-[var(--storefront-muted)]">
        {name === "landmark"
          ? t("areas.landmark")
          : t(`landing.form.${name === "fullAddress" ? "address" : name}`)}
      </span>
      <input
        {...rest}
        data-testid={`landing-${name}`}
        value={draft[name]}
        onChange={(event) => set({ ...draft, [name]: event.target.value })}
        className={FIELD}
      />
    </label>
  );
}
type FieldProps = {
  name: keyof LandingForm;
  draft: LandingForm;
  set: (form: LandingForm) => void;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "name" | "form">;

export function Fields({ where, form, set }: SelectProps) {
  const { config } = useStorefront();
  const field = { draft: form, set, required: true };
  return (
    <>
      <Field name="fullName" autoComplete="name" {...field} />
      <Field name="phone" type="tel" inputMode="tel" dir="ltr" autoComplete="tel" {...field} />
      <GovernorateSelect where={where} form={form} set={set} />
      <Field name="city" autoComplete="address-level2" {...field} />
      <Field name="fullAddress" autoComplete="street-address" {...field} />
      <Field name="landmark" maxLength={200} draft={form} set={set} />
      {config?.asksSecondPhone ? (
        <Field name="secondPhone" type="tel" inputMode="tel" dir="ltr" draft={form} set={set} />
      ) : null}
      {config?.asksNote ? <Field name="note" draft={form} set={set} /> : null}
    </>
  );
}

type SelectProps = {
  where: DeliveryAreas;
  form: LandingForm;
  set: (form: LandingForm) => void;
};

function GovernorateSelect({ where, form, set }: SelectProps) {
  return (
    <div className="text-right">
      <label className="block">
        <span className="mb-1 block text-xs font-bold text-[var(--storefront-muted)]">
          {t("landing.form.governorate")}
        </span>
        <select
          required
          data-testid="landing-governorate"
          autoComplete="address-level1"
          value={form.governorate}
          onChange={(event) => set({ ...form, governorate: event.target.value })}
          className={FIELD}
        >
          <option value="">{t(where.loadingAreas ? "areas.loading" : "areas.choose")}</option>
          {where.areas.map((area) => (
            <option key={area.key} value={area.key}>
              {area.name}
            </option>
          ))}
        </select>
      </label>
      <AreasProblem where={where} />
    </div>
  );
}
