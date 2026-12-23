/**
 * ق-173 — the one address form, used wherever a shopper writes an address.
 *
 * It lived inline in the checkout page, which was the only place an address
 * could be WRITTEN — and there it could only be created. `PATCH` and `DELETE`
 * on `/store/:slug/account/addresses/:id` had shipped with a full validation
 * schema and no caller: a saved address could be added and never corrected or
 * removed, so a shopper's list only ever grew. The addresses page (ق-173) needs
 * the same five fields for editing, and a form that exists twice is the drift
 * this repository keeps paying for — so it was lifted here rather than copied.
 *
 * `idPrefix` keeps the checkout's element ids and test ids byte-identical to
 * what they were: the browser suites find «المحافظة» by label and
 * `checkout-governorate` by test id, and a refactor must not move them.
 *
 * ق-465 — a guest who receives his own order is asked five things in all: his name and number
 * once, above, and the governorate, the city and the address here (`recipient="none"`).
 */
import { Input } from "@/components/ui/input";
import { AreasProblem } from "@/components/storefront/areas-problem";
import type { DeliveryAreas } from "@/components/storefront/use-delivery-areas";
import { SelectField } from "@/components/ui/field";
import { t } from "@/i18n";
import { iqd } from "@/lib/locale";

export type AddressDraft = {
  recipientName: string;
  fullAddress: string;
  city: string;
  governorate: string;
  phoneContact: string;
  /** ق-470: he may leave it empty. */
  landmark: string;
};
export const emptyAddress: AddressDraft = {
  recipientName: "",
  fullAddress: "",
  city: "",
  governorate: "",
  phoneContact: "",
  landmark: "",
};

type AddressInputProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** What the phone may fill by itself (S-20): the browser's own names for these fields. */
  autoComplete: string;
  phone?: boolean;
  optional?: boolean;
};

function AddressInput(props: AddressInputProps) {
  const { id, label, value, onChange, autoComplete, phone, optional } = props;
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-bold text-codiq-text-secondary">
        {label}
      </label>
      <Input
        id={id}
        value={value}
        autoComplete={autoComplete}
        onChange={(event) => onChange(event.target.value)}
        required={!optional}
        maxLength={optional ? 200 : undefined}
        className={`h-11 rounded-xl ${phone ? "text-left" : ""}`}
        {...(phone
          ? { type: "tel", inputMode: "tel", dir: "ltr", placeholder: "07XXXXXXXXX" }
          : {})}
      />
    </div>
  );
}

type AddressFormProps = {
  draft: AddressDraft;
  onChange: (next: AddressDraft) => void;
  /** The store's priced governorates (ق-162) — the shopper chooses, never types. */
  where: DeliveryAreas;
  idPrefix?: string;
  /** Who receives it. `none`: the buyer himself, whose name and number are asked elsewhere. */
  recipient?: "none" | "buyer" | "other";
};

export function AddressForm({
  draft,
  onChange,
  where,
  idPrefix = "checkout",
  recipient = "buyer",
}: AddressFormProps) {
  const set = (patch: Partial<AddressDraft>) => onChange({ ...draft, ...patch });
  // Someone else's name is not the one the phone knows.
  const own = (kind: string) => (recipient === "other" ? "off" : kind);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {recipient === "none" ? null : (
        <>
          <AddressInput
            id={`${idPrefix}-recipient`}
            label="اسم المستلم"
            autoComplete={own("name")}
            value={draft.recipientName}
            onChange={(value) => set({ recipientName: value })}
          />
          <AddressInput
            id={`${idPrefix}-phone`}
            label="هاتف المستلم"
            phone
            autoComplete={own("tel")}
            value={draft.phoneContact}
            onChange={(value) => set({ phoneContact: value })}
          />
        </>
      )}
      <GovernorateField
        id={`${idPrefix}-governorate`}
        value={draft.governorate}
        onChange={(governorate) => set({ governorate })}
        where={where}
      />
      <AddressInput
        id={`${idPrefix}-city`}
        label="المدينة"
        autoComplete="address-level2"
        value={draft.city}
        onChange={(value) => set({ city: value })}
      />
      <div className="sm:col-span-2">
        <AddressInput
          id={`${idPrefix}-address`}
          label="العنوان التفصيلي"
          autoComplete="street-address"
          value={draft.fullAddress}
          onChange={(value) => set({ fullAddress: value })}
        />
      </div>
      <div className="sm:col-span-2">
        <AddressInput
          id={`${idPrefix}-landmark`}
          label={t("areas.landmark")}
          autoComplete="off"
          optional
          value={draft.landmark}
          onChange={(value) => set({ landmark: value })}
        />
      </div>
    </div>
  );
}

type GovernorateFieldProps = {
  id: string;
  value: string;
  onChange: (governorate: string) => void;
  where: DeliveryAreas;
};

function GovernorateField({ id, value, onChange, where }: GovernorateFieldProps) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-bold text-codiq-text-secondary">
        المحافظة
      </label>
      <SelectField
        id={id}
        data-testid={id}
        required
        autoComplete="address-level1"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="" disabled>
          {t(where.loadingAreas ? "areas.loading" : "areas.choose")}
        </option>
        {where.areas.map((area) => (
          <option key={area.key} value={area.key}>
            {area.name} — {iqd(area.amountIqd)}
          </option>
        ))}
      </SelectField>
      <AreasProblem where={where} />
    </div>
  );
}
