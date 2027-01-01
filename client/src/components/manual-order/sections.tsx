/**
 * Ideas study ج-1 — the manual order's smaller parts: who, where, what was already paid, and the
 * figures. Each takes the draft and a setter; none keeps state of its own.
 */
import { LANDMARK_MAX, LANDMARK_MIN } from "@shared/storefront/landmark";
import { t } from "@/i18n";
import { GOVERNORATES } from "@shared/geo/governorates";
import { numberFormat as money } from "@/lib/locale";
import { RECEIVED_METHODS, type Draft, type ReceivedMethod, type totalsOf } from "./model";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { NumberField } from "@/components/ui/number-field";

type Edit = (patch: Partial<Draft>) => void;

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1 text-[11px] font-bold text-codiq-text-muted">
      {label}
      {children}
    </label>
  );
}

export function CustomerSection({ draft, edit }: { draft: Draft; edit: Edit }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={t("manualOrder.fullName")}>
        <TextField
          required
          minLength={2}
          data-testid="manual-order-fullName"
          value={draft.fullName}
          onChange={(event) => edit({ fullName: event.target.value })}
        />
      </Field>
      <Field label={t("manualOrder.phone")}>
        <TextField
          required
          inputMode="tel"
          placeholder="07xxxxxxxxx"
          data-testid="manual-order-phone"
          value={draft.phone}
          onChange={(event) => edit({ phone: event.target.value })}
        />
      </Field>
      <p className="text-xs leading-6 text-codiq-text-muted sm:col-span-2">
        {t("manualOrder.customerHint")}
      </p>
    </div>
  );
}

function AddressFields({
  draft,
  edit,
  tableFee,
}: {
  draft: Draft;
  edit: Edit;
  tableFee: number | null;
}) {
  return (
    <>
      <Field label={t("manualOrder.governorate")}>
        <SelectField
          required
          data-testid="manual-order-governorate"
          value={draft.governorate}
          onChange={(event) => edit({ governorate: event.target.value })}
        >
          <option value="" disabled>
            {t("manualOrder.governorate.choose")}
          </option>
          {GOVERNORATES.map((governorate) => (
            <option key={governorate.key} value={governorate.key}>
              {governorate.ar}
            </option>
          ))}
        </SelectField>
      </Field>
      <Field label={t("manualOrder.city")}>
        <TextField value={draft.city} onChange={(event) => edit({ city: event.target.value })} />
      </Field>
      <Field label={t("manualOrder.landmark")}>
        <TextField
          required
          minLength={LANDMARK_MIN}
          maxLength={LANDMARK_MAX}
          data-testid="manual-order-landmark"
          value={draft.landmark}
          onChange={(event) => edit({ landmark: event.target.value })}
        />
      </Field>
      <Field label={t("manualOrder.fee")}>
        <NumberField
          min={0}
          data-testid="manual-order-fee"
          placeholder={
            tableFee === null
              ? t("manualOrder.feeFromTable")
              : t("manualOrder.feeTable", { amount: money.format(tableFee) })
          }
          value={draft.fee}
          onChange={(event) => edit({ fee: event.target.value })}
        />
      </Field>
    </>
  );
}

export function DeliverySection({
  draft,
  edit,
  tableFee,
}: {
  draft: Draft;
  edit: Edit;
  tableFee: number | null;
}) {
  const pickup = draft.fulfilment === "pickup";
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={t("manualOrder.fulfilment")}>
        <SelectField
          data-testid="manual-order-fulfilment"
          value={draft.fulfilment}
          onChange={(event) => edit({ fulfilment: event.target.value as Draft["fulfilment"] })}
        >
          <option value="delivery">{t("manualOrder.delivery")}</option>
          <option value="pickup">{t("manualOrder.pickup")}</option>
        </SelectField>
      </Field>
      {pickup ? null : <AddressFields draft={draft} edit={edit} tableFee={tableFee} />}
    </div>
  );
}

export function PaymentSection({ draft, edit }: { draft: Draft; edit: Edit }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={t("manualOrder.received")}>
        <NumberField
          min={0}
          placeholder="0"
          data-testid="manual-order-received"
          value={draft.receivedIqd}
          onChange={(event) => edit({ receivedIqd: event.target.value })}
        />
      </Field>
      <Field label={t("manualOrder.receivedMethod")}>
        <SelectField
          data-testid="manual-order-method"
          value={draft.receivedMethod}
          onChange={(event) => edit({ receivedMethod: event.target.value as ReceivedMethod })}
        >
          {RECEIVED_METHODS.map((method) => (
            <option key={method} value={method}>
              {t(`manualOrder.method.${method}`)}
            </option>
          ))}
        </SelectField>
      </Field>
      <Field label={t("manualOrder.note")}>
        <TextAreaField
          maxLength={500}
          rows={2}
          value={draft.note}
          onChange={(event) => edit({ note: event.target.value })}
        />
      </Field>
    </div>
  );
}

export function Summary({ totals }: { totals: ReturnType<typeof totalsOf> }) {
  const rows: Array<[string, number, string?]> = [
    [t("manualOrder.subtotal"), totals.subtotal],
    [t("manualOrder.discountTotal"), totals.discount, "−"],
    [t("manualOrder.feeTotal"), totals.fee],
    [t("manualOrder.total"), totals.total],
    [t("manualOrder.receivedTotal"), totals.received, "−"],
    [t("manualOrder.remaining"), totals.remaining],
  ];
  return (
    <dl data-testid="manual-order-summary" className="grid gap-1.5 text-sm">
      {rows.map(([label, value, sign]) => (
        <div key={label} className="flex justify-between gap-3">
          <dt className="text-codiq-text-muted">{label}</dt>
          <dd className="font-bold tabular-nums text-codiq-text">
            {sign && value ? `${sign} ` : ""}
            {t("finance.amount", { amount: money.format(value) })}
          </dd>
        </div>
      ))}
    </dl>
  );
}
