/**
 * A titled, sideways-scrolling row of stores from one directory query. Hidden when the query has
 * nothing. `data-waiting` until it is known: see MarketHomePage, where the rest waits for it.
 */
import type { ReactNode } from "react";
import { useMarketStores } from "../use-market-stores";
import { StoreShelfCard } from "./StoreCards";
import { LoadingLine } from "@/components/ui/loading-line";

export function StoreShelf({
  title,
  subtitle,
  url,
  action,
  testId,
}: {
  title: string;
  subtitle?: string;
  url: string | null;
  action?: ReactNode;
  testId: string;
}) {
  const { stores, failure } = useMarketStores(url);
  if (failure || (stores && stores.length === 0)) return null;
  return (
    <section className="space-y-2" data-testid={testId} data-waiting={stores ? undefined : ""}>
      <div className="flex items-end justify-between gap-2">
        <div>
          <h2 className="text-base font-black text-codiq-text">{title}</h2>
          {subtitle ? (
            <p className="text-[11px] text-codiq-text-muted">{subtitle}</p>
          ) : null}
        </div>
        {action}
      </div>
      {stores ? (
        <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {stores.map((store) => (
            <StoreShelfCard key={store.slug} store={store} />
          ))}
        </div>
      ) : (
        <LoadingLine className="py-6 text-center text-xs" />
      )}
    </section>
  );
}
