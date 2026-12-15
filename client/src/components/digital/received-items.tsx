/**
 * Digital products — what the buyer received, on his order page (the store's account and the
 * market). Nothing shows before the order is paid: the server hands nothing over until then.
 */
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { copyAndNotify } from "@/lib/notify";
import { storefrontRequest } from "@/lib/storefront-api";
import { accountCall } from "@/market/market-shopper";

type Received = { productName: string; kind: "code" | "content"; payload: string };

/** A link only when it is plainly one (http/https); anything else stays text. */
function Payload({ value }: { value: string }) {
  const link = /^https?:\/\/\S+$/i.test(value.trim()) ? value.trim() : null;
  return link ? (
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      className="text-codiq-accent underline"
    >
      {link}
    </a>
  ) : (
    <span className="whitespace-pre-wrap">{value}</span>
  );
}

function CopyButton({ value }: { value: string }) {
  return (
    <button
      type="button"
      className="shrink-0 rounded-lg border border-codiq-border px-2 py-1 text-[11px] font-bold"
      onClick={() => void copyAndNotify(value, t("digital.copied"))}
    >
      {t("digital.copy")}
    </button>
  );
}

export function ReceivedList({ items }: { items: Received[] }) {
  return (
    <ul className="space-y-2">
      {items.map((item, index) => (
        <li
          key={`${index}-${item.payload}`}
          data-testid="digital-received-item"
          className="flex items-start justify-between gap-3 rounded-xl bg-codiq-neutral-soft p-3 text-sm"
        >
          <div className="min-w-0 break-all">
            <p className="text-[11px] text-codiq-text-muted">{item.productName}</p>
            {item.kind === "code" ? (
              <code className="font-mono font-bold text-codiq-text">{item.payload}</code>
            ) : (
              <Payload value={item.payload} />
            )}
          </div>
          <CopyButton value={item.payload} />
        </li>
      ))}
    </ul>
  );
}

function ReceivedSection({ load }: { load: () => Promise<{ items: Received[] }> }) {
  const [items, setItems] = useState<Received[]>([]);
  useEffect(() => {
    load()
      .then((body) => setItems(body.items))
      .catch(() => setItems([]));
  }, [load]);
  if (!items.length) return null;
  return (
    <section
      data-testid="digital-received"
      className="space-y-3 rounded-[24px] border border-codiq-border bg-codiq-surface p-5 shadow-sm"
    >
      <div>
        <h2 className="text-base font-black text-codiq-text">{t("digital.received")}</h2>
        <p className="mt-1 text-xs text-codiq-text-muted">{t("digital.receivedHint")}</p>
      </div>
      <ReceivedList items={items} />
    </section>
  );
}

export function StorefrontDigitalItems({
  storeSlug,
  orderId,
}: {
  storeSlug: string;
  orderId: string;
}) {
  const [load] = useState(
    () => () =>
      storefrontRequest<{ items: Received[] }>(
        `/api/store/${encodeURIComponent(storeSlug)}/account/orders/${encodeURIComponent(orderId)}/digital`
      )
  );
  return <ReceivedSection load={load} />;
}

export function MarketDigitalItems({ orderId }: { orderId: string }) {
  const [load] = useState(
    () => () =>
      accountCall<{ items: Received[] }>(
        `/api/market/orders/${encodeURIComponent(orderId)}/digital`
      )
  );
  return <ReceivedSection load={load} />;
}
