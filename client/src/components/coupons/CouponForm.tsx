/**
 * The coupon editor — new or edit. Split from manager.tsx (ع-6) with the same fields, test ids
 * and words; the words now come from the catalog (i18n/ar-coupons.ts).
 */
import { LoaderCircle, TicketPercent } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { type CouponKind, type Draft, COUPON_KINDS, Field, inputClass, kindLabels } from "./shared";
import { CouponGroupField } from "./group-field";

type NumberField = "percentOff" | "amountOffIqd" | "minSubtotalIqd";
type CapField = "maxUsesTotal" | "maxUsesPerCustomer";

type DraftProps = { draft: Draft; setDraft: (draft: Draft) => void };

export function CouponForm({
  storeSlug,
  draft,
  setDraft,
  editing,
  busy,
  onSubmit,
  onCancelEdit,
}: DraftProps & {
  storeSlug: string;
  editing: boolean;
  busy: boolean;
  onSubmit: (event: React.FormEvent) => void;
  onCancelEdit: () => void;
}) {
  return (
    <form
      onSubmit={onSubmit}
      className="space-y-5 rounded-[26px] border border-codiq-surface bg-codiq-surface p-6 shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-8"
    >
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-codiq-accent-soft text-codiq-accent">
          <TicketPercent className="h-5 w-5" />
        </span>
        <div>
          <h2 className="font-bold text-codiq-text">
            {t(editing ? "coupon.form.titleEdit" : "coupon.form.titleNew")}
          </h2>
          <p className="text-xs text-codiq-text-muted">{t("coupon.form.intro")}</p>
        </div>
      </div>
      <CouponFields draft={draft} setDraft={setDraft} />
      <CouponGroupField
        storeSlug={storeSlug}
        value={draft.customerGroupId}
        onChange={(customerGroupId) => setDraft({ ...draft, customerGroupId })}
      />
      <Field label={t("coupon.form.campaign")}>
        <input
          data-testid="coupon-campaign"
          value={draft.campaignTag}
          maxLength={40}
          placeholder={t("coupon.form.campaignPlaceholder")}
          onChange={(event) => setDraft({ ...draft, campaignTag: event.target.value })}
          className={inputClass}
        />
      </Field>
      <div className="flex gap-2">
        <Button
          disabled={busy}
          type="submit"
          data-testid="coupon-submit"
          className="rounded-xl bg-codiq-accent px-5"
        >
          {busy ? (
            <LoaderCircle className="ml-2 h-4 w-4 animate-spin" />
          ) : (
            <TicketPercent className="ml-2 h-4 w-4" />
          )}
          {t(editing ? "coupon.form.save" : "coupon.form.create")}
        </Button>
        {editing ? (
          <Button type="button" variant="outline" className="rounded-xl" onClick={onCancelEdit}>
            {t("coupon.form.cancelEdit")}
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function CouponFields({ draft, setDraft }: DraftProps) {
  const set = (field: keyof Draft) => (event: { target: { value: string } }) =>
    setDraft({ ...draft, [field]: event.target.value });
  const numberInput = (field: NumberField | CapField, min: string, required = false) => (
    <input
      required={required}
      type="number"
      min={min}
      max={field === "percentOff" ? "100" : undefined}
      value={draft[field]}
      onChange={set(field)}
      className={inputClass}
    />
  );
  const dateInput = (field: "startsAt" | "endsAt") => (
    <input type="date" value={draft[field]} onChange={set(field)} className={inputClass} />
  );
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Field label={t("coupon.form.code")}>
        <input
          required
          id="coupon-code"
          data-testid="coupon-code-input"
          value={draft.code}
          onChange={set("code")}
          placeholder={t("coupon.form.codePlaceholder")}
          className={inputClass}
        />
      </Field>
      <Field label={t("coupon.form.kind")}>
        <select
          value={draft.kind}
          onChange={(event) => setDraft({ ...draft, kind: event.target.value as CouponKind })}
          className={inputClass}
        >
          {COUPON_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {kindLabels[kind]}
            </option>
          ))}
        </select>
      </Field>
      {draft.kind === "percent" ? (
        <Field label={t("coupon.form.percentOff")}>{numberInput("percentOff", "1", true)}</Field>
      ) : null}
      {draft.kind === "fixed" ? (
        <Field label={t("coupon.form.amountOff")}>{numberInput("amountOffIqd", "1", true)}</Field>
      ) : null}
      <Field label={t("coupon.form.minSubtotal")}>{numberInput("minSubtotalIqd", "0")}</Field>
      <Field label={t("coupon.form.maxUsesTotal")}>{numberInput("maxUsesTotal", "1")}</Field>
      <Field label={t("coupon.form.maxUsesPerCustomer")}>
        {numberInput("maxUsesPerCustomer", "1")}
      </Field>
      <Field label={t("coupon.form.startsAt")}>{dateInput("startsAt")}</Field>
      <Field label={t("coupon.form.endsAt")}>{dateInput("endsAt")}</Field>
    </div>
  );
}
