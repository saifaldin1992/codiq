/**
 * Ideas study س-3 — the seller box under a market product: who sells it, how
 * shoppers rate the store, how fast it answers, and every way to reach it
 * (in-app message, a call, WhatsApp). Read from the store's own market page, so
 * the figures are the ones its page shows.
 */
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { BadgeCheck, ChevronLeft, Clock, MessageCircle, Phone, Star, Store } from "lucide-react";
import { marketGet } from "../market-api";
import { MessageStoreButton } from "../pages/MarketMessagesPages";
import { LOCALE } from "@/lib/locale";
import { t } from "@/i18n";
import { Card } from "@/components/ui/card";

type StorePage = {
  store: { whatsapp: string | null; phone: string | null };
  reputation: { rating: number | null; ratingCount: number; medianResponseMinutes: number | null };
};
const chip =
  "inline-flex items-center gap-1 rounded-full bg-codiq-surface-sunken px-3 py-1.5 text-xs font-bold text-codiq-text";

function ReputationLine({ reputation }: { reputation: StorePage["reputation"] }) {
  if (reputation.rating === null && reputation.medianResponseMinutes === null) return null;
  return (
    <p className="flex flex-wrap gap-3 text-xs text-codiq-text-secondary">
      {reputation.rating !== null ? (
        <span className="inline-flex items-center gap-1" data-testid="seller-box-rating">
          <Star className="h-3.5 w-3.5 fill-codiq-rating text-codiq-rating" />
          {t("sellerBox.rating", {
            rating: reputation.rating.toLocaleString(LOCALE, { maximumFractionDigits: 1 }),
            count: reputation.ratingCount.toLocaleString(LOCALE),
          })}
        </span>
      ) : null}
      {reputation.medianResponseMinutes !== null ? (
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3.5 w-3.5" />
          {t("sellerBox.response", {
            minutes: reputation.medianResponseMinutes.toLocaleString(LOCALE),
          })}
        </span>
      ) : null}
    </p>
  );
}

export function SellerBox({ store }: { store: { slug: string; name: string; verified: boolean } }) {
  const [page, setPage] = useState<StorePage | null>(null);
  useEffect(() => {
    marketGet<StorePage>(`/api/market/stores/${encodeURIComponent(store.slug)}`)
      .then(setPage)
      .catch(() => setPage(null));
  }, [store.slug]);
  const digits = (value: string) => value.replace(/[^\d+]/g, "");

  return (
    <Card as="section" look="md" className="space-y-3">
      <Link
        href={`/s/${encodeURIComponent(store.slug)}`}
        className="flex items-center justify-between"
        data-testid="market-product-store"
      >
        <span className="flex items-center gap-2 text-sm font-bold text-codiq-text">
          <Store className="h-5 w-5 text-codiq-accent" /> {store.name}
          {store.verified ? <BadgeCheck className="h-4 w-4 text-codiq-accent" /> : null}
        </span>
        <span className="flex items-center gap-1 text-xs font-bold text-codiq-accent">
          {t("sellerBox.visit")} <ChevronLeft className="h-4 w-4" />
        </span>
      </Link>
      {page ? <ReputationLine reputation={page.reputation} /> : null}
      <div className="flex flex-wrap gap-2">
        <MessageStoreButton storeSlug={store.slug} compact />
        {page?.store.phone ? (
          <a href={`tel:${digits(page.store.phone)}`} className={chip}>
            <Phone className="h-4 w-4" /> {t("sellerBox.call")}
          </a>
        ) : null}
        {page?.store.whatsapp ? (
          <a
            href={`https://wa.me/${page.store.whatsapp.replace(/[^\d]/g, "")}`}
            target="_blank"
            rel="noopener noreferrer"
            className={chip}
          >
            <MessageCircle className="h-4 w-4" /> {t("sellerBox.whatsapp")}
          </a>
        ) : null}
      </div>
    </Card>
  );
}
