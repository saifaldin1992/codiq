/**
 * ق-515 — «طلب باسم رقمك»: the page behind the link in a store's message about an order whose
 * number was not confirmed. The link reaches that number alone, so whoever opens it answers for it.
 * Nothing changes until he presses: message apps open links by themselves.
 */
import "@/i18n/for-phone-code"; // first: its words
import { useCallback, useEffect, useState } from "react";
import { useParams } from "wouter";
import { StoreCodeStep } from "@/components/phone-code";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LoadingLine } from "@/components/ui/loading-line";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { displayPhone } from "@/lib/contact-links";
import { dateTimeFormat } from "@/lib/locale";
import { errorMessage, storefrontRequest } from "@/lib/storefront-api";

type State = "confirmed" | "unconfirmed" | "disputed";
type Seen = {
  storeName: string;
  order: {
    phone: string;
    state: State;
    orderNumber: string;
    createdAt: string;
    cash: boolean;
  };
};

function useNumberOrder(slug: string) {
  const [token] = useState(() => new URLSearchParams(window.location.search).get("t") ?? "");
  const [seen, setSeen] = useState<Seen | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const post = useCallback(
    <T,>(path: string, body: object) =>
      storefrontRequest<T>(`/api/store/${encodeURIComponent(slug)}/number-orders/${path}`, {
        method: "POST",
        body: JSON.stringify({ token, ...body }),
      }),
    [slug, token]
  );
  useEffect(() => {
    post<Seen>("view", {})
      .then(setSeen)
      .catch((error) => setFailure(errorMessage(error)));
  }, [post]);

  /** The state after his answer; null when it did not arrive. */
  async function say(answer: "mine" | "not_mine"): Promise<State | null> {
    setBusy(true);
    setFailure(null);
    try {
      const { state } = await post<{ state: State }>("answer", { answer });
      setSeen((now) => now && { ...now, order: { ...now.order, state } });
      return state;
    } catch (error) {
      setFailure(errorMessage(error));
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { seen, failure, busy, say };
}

function Facts({ order }: { order: Seen["order"] }) {
  const rows = [
    ["numberOwner.number", order.orderNumber],
    ["numberOwner.time", dateTimeFormat.format(new Date(order.createdAt))],
    ["numberOwner.payment", t(order.cash ? "numberOwner.cash" : "numberOwner.otherPayment")],
  ] as const;
  return (
    <dl className="space-y-2 rounded-2xl bg-codiq-surface-sunken p-4 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-3">
          <dt className="text-codiq-text-muted">{t(label)}</dt>
          <dd className="font-bold text-codiq-text">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const Said = ({ title, more }: { title: string; more?: string }) => (
  <div role="status" className="space-y-2 text-center" data-testid="number-owner-said">
    <p className="text-lg font-black text-codiq-text">{title}</p>
    {more ? <p className="text-sm leading-6 text-codiq-text-muted">{more}</p> : null}
  </div>
);

export default function StorefrontNumberOwnerPage() {
  const { storeSlug } = useParams<{ storeSlug: string }>();
  const { seen, failure, busy, say } = useNumberOrder(storeSlug);
  const [coding, setCoding] = useState(false);
  const [willCall, setWillCall] = useState(false);

  /** «لي»: a device that read a code confirms at once; any other one types it first. */
  const mine = async () => setCoding((await say("mine")) === "unconfirmed");
  async function afterCode() {
    const state = await say("mine");
    setCoding(false);
    setWillCall(state === "unconfirmed");
  }
  return (
    <Card as="section" look="lg soft" className="mx-auto max-w-md space-y-5">
      <Notice tone="danger">{failure}</Notice>
      {!seen && !failure ? <LoadingLine>{t("numberOwner.reading")}</LoadingLine> : null}
      {seen ? (
        <Answer
          {...{ seen, busy, willCall }}
          onMine={() => void mine()}
          onNotMine={() => void say("not_mine")}
        />
      ) : null}
      {seen && coding ? (
        <StoreCodeStep
          slug={storeSlug}
          phone={seen.order.phone}
          onReady={afterCode}
          onClose={() => setCoding(false)}
        />
      ) : null}
    </Card>
  );
}

type AnswerProps = {
  seen: Seen;
  busy: boolean;
  willCall: boolean;
  onMine: () => void;
  onNotMine: () => void;
};

function Answer({ seen, busy, willCall, onMine, onNotMine }: AnswerProps) {
  const { order, storeName: store } = seen;
  if (order.state === "disputed")
    return <Said title={t("numberOwner.disputed")} more={t("numberOwner.disputedMore")} />;
  if (order.state === "confirmed")
    return <Said title={t("numberOwner.confirmed")} more={t("numberOwner.confirmedMore")} />;
  if (willCall) return <Said title={t("numberOwner.willCall")} />;
  // Isolated: a number in the middle of an Arabic line keeps its own direction.
  const phone = `\u2066${displayPhone(order.phone)}\u2069`;
  return (
    <>
      <div className="space-y-2">
        <h1 className="text-xl font-black text-codiq-text">{t("numberOwner.title")}</h1>
        <p className="text-sm leading-7 text-codiq-text-secondary">
          {t("numberOwner.lead", { phone, store })}
        </p>
      </div>
      <Facts order={order} />
      <div className="space-y-2">
        <Button
          type="button"
          variant="destructive-soft"
          className="h-12 w-full font-black"
          data-testid="number-owner-not-mine"
          disabled={busy}
          onClick={onNotMine}
        >
          {t("numberOwner.notMine")}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-12 w-full font-bold"
          data-testid="number-owner-mine"
          disabled={busy}
          onClick={onMine}
        >
          {t("numberOwner.mine")}
        </Button>
      </div>
    </>
  );
}
