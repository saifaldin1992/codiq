/**
 * Ideas study م-1 — the inline order form on an ad landing page, for a guest. The order holds
 * this product alone (the owner's rule): whatever is in his cart stays there. Cash on delivery.
 */
import { useEffect, useState, type FormEvent } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { useStorefront } from "@/components/StorefrontProvider";
import { t } from "@/i18n";
import { errorMessage, formatIqd, storefrontApi, type DeliveryArea } from "@/lib/storefront-api";
import { trackPurchase } from "@/lib/storefront-pixels";
import { placeLandingOrder, type LandingForm } from "./api";
import { DeliveryWindow } from "../delivery-window";

export const LANDING_FORM_ID = "landing-order";
const EMPTY: LandingForm = {
  fullName: "",
  phone: "",
  governorate: "",
  city: "",
  fullAddress: "",
  note: "",
};
const FIELD =
  "w-full rounded-xl border border-[var(--storefront-border)] bg-[var(--storefront-canvas)] px-3.5 py-2.5 text-sm";

type Props = {
  storeSlug: string;
  variantId: string;
  quantity: number;
  unitPriceIqd: number;
  freeDelivery: boolean; // ك-5: the checkout charges no fee for it
};

function useAreas(storeSlug: string) {
  const [areas, setAreas] = useState<DeliveryArea[] | null>(null);
  useEffect(() => {
    let live = true;
    storefrontApi
      .deliveryAreas(storeSlug)
      .then((data) => live && setAreas(data.areas))
      .catch(() => live && setAreas([]));
    return () => {
      live = false;
    };
  }, [storeSlug]);
  return areas;
}

/** One key per filled form: a second tap is the same order, a new form a new one. */
function useLandingSubmit({ storeSlug, variantId, quantity }: Props) {
  const { setCustomer, setNotice, refreshCart } = useStorefront();
  const [, navigate] = useLocation();
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(form: LandingForm) {
    setBusy(true);
    setError(null);
    try {
      const result = await placeLandingOrder(storeSlug, { ...form, variantId, quantity }, key);
      setKey(crypto.randomUUID());
      if (!result.replayed) trackPurchase(result.order.totalIqd, result.order.orderNumber);
      if (result.account) {
        setCustomer(result.account);
        await refreshCart().catch(() => undefined);
        navigate(`/store/${storeSlug}/account/orders/${result.order.id}`);
        return;
      }
      setNotice(t("landing.placed", { number: result.order.orderNumber }));
      navigate(`/store/${storeSlug}/track?order=${encodeURIComponent(result.order.orderNumber)}`);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, submit };
}

function Field({ name, draft, set, ...rest }: FieldProps) {
  return (
    <label className="block text-right">
      <span className="mb-1 block text-xs font-bold text-[var(--storefront-muted)]">
        {t(`landing.form.${name === "fullAddress" ? "address" : name}`)}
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

function Totals({ items, fee }: { items: number; fee: number | null }) {
  return (
    <dl className="space-y-1 rounded-xl bg-[var(--storefront-accent-soft)] p-3 text-sm">
      <div className="flex justify-between">
        <dt>{t("landing.form.delivery")}</dt>
        <dd className="tabular-nums" data-testid="landing-fee">
          {fee === null ? "—" : fee === 0 ? t("storefront.freeDelivery") : formatIqd.format(fee)}
        </dd>
      </div>
      <div className="flex justify-between font-black text-[var(--storefront-accent)]">
        <dt>{t("landing.form.total")}</dt>
        <dd className="tabular-nums" data-testid="landing-total">
          {formatIqd.format(items + (fee ?? 0))}
        </dd>
      </div>
    </dl>
  );
}

export function LandingOrderForm(props: Props) {
  const areas = useAreas(props.storeSlug);
  const [form, setForm] = useState<LandingForm>(EMPTY);
  const { busy, error, submit } = useLandingSubmit(props);
  const area = areas?.find((entry) => entry.key === form.governorate);
  const rate = area?.amountIqd ?? null;
  const fee = rate !== null && props.freeDelivery ? 0 : rate;
  const complete = [form.fullName, form.phone, form.city, form.fullAddress].every((v) => v.trim());
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!complete || fee === null || busy) return;
    void submit(form);
  }
  const field = { draft: form, set: setForm, required: true };
  return (
    <form
      id={LANDING_FORM_ID}
      onSubmit={onSubmit}
      data-testid="landing-form"
      className="mt-5 scroll-mt-24 space-y-3 rounded-2xl border-2 border-[var(--storefront-accent)] p-4"
    >
      <h2 className="font-black text-[var(--storefront-text)]">{t("landing.form.title")}</h2>
      <Field name="fullName" autoComplete="name" {...field} />
      <Field name="phone" type="tel" inputMode="tel" autoComplete="tel" {...field} />
      <GovernorateSelect areas={areas} form={form} set={setForm} />
      <Field name="city" {...field} />
      <Field name="fullAddress" autoComplete="street-address" {...field} />
      <Field name="note" draft={form} set={setForm} />
      <Totals items={props.unitPriceIqd * props.quantity} fee={fee} />
      <DeliveryWindow days={area?.days} />
      <p className="text-xs text-[var(--storefront-muted)]">{t("landing.form.alone")}</p>
      {error ? (
        <p role="alert" className="text-sm font-bold text-codiq-danger">
          {error}
        </p>
      ) : null}
      <Button
        type="submit"
        data-testid="landing-submit"
        disabled={busy || !complete || fee === null}
        className="h-12 w-full rounded-xl bg-[var(--storefront-accent)] font-bold hover:bg-[var(--storefront-accent-hover)]"
      >
        {busy ? t("landing.form.sending") : t("landing.form.submit")}
      </Button>
    </form>
  );
}

type SelectProps = {
  areas: DeliveryArea[] | null;
  form: LandingForm;
  set: (form: LandingForm) => void;
};

function GovernorateSelect({ areas, form, set }: SelectProps) {
  if (areas && !areas.length)
    return <p className="text-sm text-[var(--storefront-muted)]">{t("landing.form.noAreas")}</p>;
  return (
    <label className="block text-right">
      <span className="mb-1 block text-xs font-bold text-[var(--storefront-muted)]">
        {t("landing.form.governorate")}
      </span>
      <select
        required
        data-testid="landing-governorate"
        value={form.governorate}
        onChange={(event) => set({ ...form, governorate: event.target.value })}
        className={FIELD}
      >
        <option value="">{t("landing.form.chooseGovernorate")}</option>
        {(areas ?? []).map((area) => (
          <option key={area.key} value={area.key}>
            {area.name}
          </option>
        ))}
      </select>
    </label>
  );
}
