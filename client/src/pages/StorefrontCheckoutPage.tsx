/**
 * ق-203 — checkout in the reference's arrangement, on the platform's rules.
 *
 * Three ways in, one page: a signed-in shopper with his saved addresses; a GUEST (ق-201) who
 * types his name, phone and address when the merchant allows it; else the sign-in door. Then
 * the payment methods (ق-209), the delivery note, the coupon, the points (accounts only), the
 * bundles (م-4), and the summary whose total is the one the server will compute.
 */
import "@/i18n/for-customer-buying"; // first: its words
import { useState, type FormEvent } from "react";
import { t } from "@/i18n";
import * as extras from "@/components/storefront/checkout-extras";
import { card, signInHref } from "@/components/storefront/checkout/look";
import { StoreCodeStep } from "@/components/phone-code";
import { readyToReview, submitOrder } from "@/components/storefront/checkout/place-order";
import { reviewed } from "@/components/storefront/checkout/reviewed";
import { OrderReview } from "@/components/storefront/order-review";
import { orderView, type OrderView } from "@/components/storefront/checkout/sums";
import { useCheckout } from "@/components/storefront/checkout/use-checkout";
import { EmptyState, ErrorState, StoreFaceWait } from "@/components/StorefrontStates";
import { AddressCard } from "@/components/storefront/checkout/AddressCard";
import { GuestCard } from "@/components/storefront/checkout/GuestCard";
import { AskedBoxes } from "@/components/storefront/checkout/NoteCard";
import { PickupCard } from "@/components/storefront/checkout/PickupCard";
import { PaymentCard } from "@/components/storefront/checkout/PaymentCard";
import { Refusal } from "@/components/storefront/checkout/Refusal";
import { SummaryCard } from "@/components/storefront/checkout/SummaryCard";

export default function StorefrontCheckoutPage() {
  const page = useCheckout();
  const { slug, cart, customer, config, guestMode, loading, navigate, refreshAll } = page;

  if (loading || (!customer && !config)) return <StoreFaceWait label="جارٍ تجهيز الطلب…" />;
  if (!customer && !guestMode)
    return (
      <EmptyState
        title="سجّل الدخول لإتمام الطلب"
        detail="يطلب هذا المتجر حساب زبون لإتمام الطلب."
        action={{
          label: "تسجيل الدخول",
          onClick: () => navigate(signInHref(slug)),
        }}
      />
    );
  if (!cart) return <ErrorState message="تعذّر تحميل السلة." retry={() => void refreshAll()} />;
  if (!cart.items.length)
    return (
      <EmptyState
        title="سلتك فارغة"
        detail={page.pageError ?? "أضف منتجاً واحداً على الأقل قبل إتمام الطلب."}
        action={{ label: "تصفح المنتجات", onClick: () => navigate(`/store/${slug}/products`) }}
      />
    );
  return <CheckoutForm order={orderView(page, cart)} />;
}

function CheckoutForm({ order }: { order: OrderView }) {
  const { digitalOnly } = order;
  const [reviewing, setReviewing] = useState(false); // ق-505
  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!order.submitting && readyToReview(order)) setReviewing(true);
  }
  // A refusal closes it: what changed is on the page behind.
  const confirm = () => submitOrder(order).finally(() => setReviewing(false));

  return (
    <section className="space-y-6">
      <div>
        <p className="text-sm font-bold text-codiq-accent">إتمام الطلب</p>
        <h1 className="mt-1 text-2xl font-black text-codiq-text sm:text-3xl">تأكيد الطلب</h1>
        <p className="mt-2 text-sm leading-6 text-codiq-text-muted">{t("checkout.lead")}</p>
      </div>
      <Refusal order={order} />
      <form className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]" onSubmit={review}>
        <div className="space-y-4">
          <GuestCard order={order} />
          {digitalOnly ? <extras.DigitalNoAddress className={card} /> : null}
          <PickupCard order={order} />
          <AddressCard order={order} />
          <PaymentCard order={order} />
          <AskedBoxes order={order} />
        </div>
        <SummaryCard order={order} />
      </form>
      {reviewing ? (
        <OrderReview
          order={reviewed(order)}
          busy={order.submitting}
          onConfirm={() => void confirm()}
          onClose={() => setReviewing(false)}
        />
      ) : null}
      {order.codeAsked ? (
        <StoreCodeStep
          ordering
          slug={order.slug}
          phone={order.guestMode ? order.guestPhone : (order.customer?.phoneNormalized ?? "")}
          onPhone={order.guestMode ? order.setGuestPhone : undefined}
          onReady={() => submitOrder(order)}
          onClose={() => order.setCodeAsked(false)}
        />
      ) : null}
    </section>
  );
}
