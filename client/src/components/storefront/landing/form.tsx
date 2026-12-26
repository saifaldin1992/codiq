/**
 * Ideas study م-1, ق-465 — the order form on the product page, for a guest: five fields, a
 * landmark and a note. The order holds this product alone (the owner's rule): whatever is in
 * his cart stays there. Cash on delivery.
 */
import "@/i18n/for-order-form"; // first: its words
import { useState, type FormEvent } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { NEEDS_CODE, StoreCodeStep } from "@/components/phone-code";
import { useStorefront } from "@/components/StorefrontProvider";
import { t } from "@/i18n";
import { orderPlacedBefore } from "@/lib/checkout-api";
import { iqd } from "@/lib/locale";
import {
  errorMessage,
  formatIqd,
  StorefrontApiError,
  type DeliveryArea,
} from "@/lib/storefront-api";
import { trackPurchase } from "@/lib/storefront-pixels";
import { deliversFree } from "@shared/storefront/free-delivery";
import { Notice } from "@/components/ui/notice";
import { OrderReview, type Reviewed } from "../order-review";
import { placeLandingOrder, type LandingForm } from "./api";
import { AreasProblem } from "../areas-problem";
import { DeliveryWindow } from "../delivery-window";
import { useDeliveryAreas, type DeliveryAreas } from "../use-delivery-areas";
import { sumsIn, useServerTotal, type ServerSums } from "../use-server-total";

const EMPTY: LandingForm = {
  fullName: "",
  phone: "",
  governorate: "",
  city: "",
  fullAddress: "",
  landmark: "",
  note: "",
};
const FIELD =
  "w-full rounded-xl border border-[var(--storefront-border)] bg-[var(--storefront-canvas)] px-3.5 py-2.5 text-sm";

type Shown = {
  storeSlug: string;
  productName: string;
  variantId: string;
  quantity: number;
  unitPriceIqd: number;
  freeDelivery: boolean; // ك-5: the checkout charges no fee for it
};
/** `onMoved`: the server charges another total than the one shown, and names it (ق-464). */
type Props = Shown & { onMoved: (sums: ServerSums) => void };

/**
 * One key until the server answers: an order whose answer was lost is sent again under the same
 * key, so it is one order however many presses. An answer — placed or refused — ends the key.
 */
function useLandingSubmit({ storeSlug, variantId, quantity, onMoved }: Props) {
  const { customer, setCustomer, setNotice, refreshCart } = useStorefront();
  const [, navigate] = useLocation();
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [codeAsked, setCodeAsked] = useState(false); // ق-515
  const track = (number: string) =>
    navigate(`/store/${storeSlug}/track?order=${encodeURIComponent(number)}`);

  async function placed(answer: Awaited<ReturnType<typeof placeLandingOrder>>) {
    const { account, order, replayed } = answer;
    if (!replayed) trackPurchase(order.totalIqd, order.orderNumber);
    if (!account) {
      setNotice(t("landing.placed", { number: order.orderNumber }));
      return track(order.orderNumber);
    }
    setCustomer(account);
    await refreshCart().catch(() => undefined);
    navigate(`/store/${storeSlug}/account/orders/${order.id}`);
  }

  function refused(caught: unknown, totalIqd: number) {
    const lost = caught instanceof StorefrontApiError && caught.status === 0;
    if (lost) return setError(t("checkout.noAnswer"));
    const needsCode = caught instanceof StorefrontApiError && caught.code === NEEDS_CODE;
    setCodeAsked(needsCode);
    if (needsCode) return;
    setKey(crypto.randomUUID());
    const earlier = orderPlacedBefore(caught);
    if (earlier) {
      setNotice(t("checkout.placedBefore", { number: earlier.orderNumber }));
      return customer
        ? navigate(`/store/${storeSlug}/account/orders/${earlier.id}`)
        : track(earlier.orderNumber);
    }
    const now = sumsIn(caught);
    if (!now) return setError(errorMessage(caught));
    // The price or the fee moved while he was filling the form: he sees both, then presses again.
    setError(t("checkout.price.total", { was: iqd(totalIqd), now: iqd(now.totalIqd) }));
    onMoved(now);
  }

  async function submit(form: LandingForm, expectedTotalIqd: number) {
    setBusy(true);
    setError(null);
    try {
      const body = { ...form, variantId, quantity, expectedTotalIqd };
      const answer = await placeLandingOrder(storeSlug, body, key);
      setKey(crypto.randomUUID());
      await placed(answer);
    } catch (caught) {
      refused(caught, expectedTotalIqd);
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, submit, codeAsked, setCodeAsked };
}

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

function Totals({ total, fee }: { total: number; fee: number | null }) {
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
          {formatIqd.format(total)}
        </dd>
      </div>
    </dl>
  );
}

/** What this very order comes to: the page's sum, or the server's once it has named another. */
function useSum({ quantity, unitPriceIqd, freeDelivery, variantId }: Shown, area?: DeliveryArea) {
  const { toldFor, tellTotal } = useServerTotal();
  const order = [variantId, quantity, area?.key].join("|");
  const told = toldFor(order);
  const rate = area?.amountIqd ?? null;
  const goods = unitPriceIqd * quantity;
  const free = deliversFree([{ freeDelivery }], goods, useStorefront().config?.freeDeliveryFromIqd);
  const fee = told?.deliveryFeeIqd ?? (rate !== null && free ? 0 : rate);
  const total = told?.totalIqd ?? goods + (fee ?? 0);
  return { fee, total, agree: (now: ServerSums) => tellTotal(order, now) };
}

type Sum = { area: string; fee: number; total: number };

function reviewed(shown: Shown, form: LandingForm, { area, fee, total }: Sum): Reviewed {
  const { productName: name, quantity, unitPriceIqd, variantId: key } = shown;
  const goods = unitPriceIqd * quantity;
  return {
    lines: [{ key, name, quantity, totalIqd: goods }],
    who: [form.fullName.trim(), form.phone.trim()],
    address: [area, form.city, form.fullAddress, form.landmark].map((part) => part.trim()),
    payment: t("landing.form.cash"),
    discountIqd: goods + fee - total,
    feeIqd: fee,
    totalIqd: total,
  };
}

export function LandingOrderForm({ onStale, ...props }: Shown & { onStale: () => void }) {
  const where = useDeliveryAreas(props.storeSlug);
  const [form, setForm] = useState<LandingForm>(EMPTY);
  const area = where.areas.find((entry) => entry.key === form.governorate);
  const { fee, total, agree } = useSum(props, area);
  const onMoved = (now: ServerSums) => {
    agree(now);
    where.loadAreas();
    onStale();
  };
  const { busy, error, submit, ...code } = useLandingSubmit({ ...props, onMoved });
  const [reviewing, setReviewing] = useState(false); // ق-505
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // An empty field never gets here: the browser stops at it and points it out.
    if (fee !== null && !busy) setReviewing(true);
  }
  const confirm = () => submit(form, total).finally(() => setReviewing(false));
  return (
    <form
      onSubmit={onSubmit}
      data-testid="landing-form"
      className="space-y-3 rounded-2xl border-2 border-[var(--storefront-accent)] p-4"
    >
      <h2 className="font-black text-[var(--storefront-text)]">{t("landing.form.title")}</h2>
      <Fields where={where} form={form} set={setForm} />
      <Totals total={total} fee={fee} />
      <DeliveryWindow days={area?.days} />
      <p className="text-xs text-[var(--storefront-muted)]">{t("landing.form.alone")}</p>
      <Notice tone="danger">{error}</Notice>
      <Button
        type="submit"
        data-testid="landing-submit"
        disabled={busy}
        className="h-12 w-full bg-[var(--storefront-accent)] font-bold hover:bg-[var(--storefront-accent-hover)]"
      >
        {busy ? t("landing.form.sending") : t("landing.form.submit")}
      </Button>
      {reviewing && fee !== null ? (
        <OrderReview
          order={reviewed(props, form, { area: area?.name ?? "", fee, total })}
          busy={busy}
          onConfirm={() => void confirm()}
          onClose={() => setReviewing(false)}
        />
      ) : null}
      {code.codeAsked ? (
        <StoreCodeStep
          ordering
          slug={props.storeSlug}
          phone={form.phone}
          onPhone={(phone) => setForm({ ...form, phone })}
          onReady={() => submit(form, total)}
          onClose={() => code.setCodeAsked(false)}
        />
      ) : null}
    </form>
  );
}

function Fields({ where, form, set }: SelectProps) {
  const field = { draft: form, set, required: true };
  return (
    <>
      <Field name="fullName" autoComplete="name" {...field} />
      <Field name="phone" type="tel" inputMode="tel" dir="ltr" autoComplete="tel" {...field} />
      <GovernorateSelect where={where} form={form} set={set} />
      <Field name="city" autoComplete="address-level2" {...field} />
      <Field name="fullAddress" autoComplete="street-address" {...field} />
      <Field name="landmark" maxLength={200} draft={form} set={set} />
      <Field name="note" draft={form} set={set} />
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
