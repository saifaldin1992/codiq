import { BadgeCheck, ExternalLink, Share2, ShoppingBag } from "lucide-react";
import { HomeBalance } from "@/components/home/HomeBalance";
import { Button, buttonLook } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { HomeView } from "./merchant-home";

/** Send the store's address to someone, or open it. */
function StoreLinks({ storeUrl, share }: Pick<HomeView, "storeUrl" | "share">) {
  return (
    <div className="flex items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => void share()}
        data-testid="home-share"
      >
        <Share2 className="ml-1.5 h-4 w-4" />
        مشاركة
      </Button>
      <a
        href={storeUrl}
        target="_blank"
        rel="noreferrer"
        data-testid="home-open-store"
        className={buttonLook({ size: "sm" })}
      >
        <ExternalLink className="h-4 w-4" />
        الانتقال إلى المتجر
      </a>
    </div>
  );
}

/** The store's name and address, its balance, and its link to share. */
export function HomeIdentity({ view }: { view: HomeView }) {
  const { store, storeUrl, home, share, navigate, dashboard } = view;
  return (
    <Card
      as="section"
      data-testid="home-identity"
      className="flex flex-wrap items-center justify-between gap-4"
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-codiq-accent-soft text-codiq-accent-on-soft">
          {store.hasLogo ? (
            <img
              loading="eager"
              src={`/api/store/${encodeURIComponent(store.slug)}/logo`}
              alt=""
              className="h-12 w-12 rounded-2xl object-cover"
            />
          ) : (
            <ShoppingBag className="h-5 w-5" />
          )}
        </span>
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-lg font-black text-codiq-text">
            {store.name}
            {store.verifiedAt ? (
              <BadgeCheck className="h-4 w-4 text-codiq-accent" aria-label="موثّق" />
            ) : null}
          </p>
          <p className="truncate text-xs text-codiq-text-muted" dir="ltr">
            {store.customDomain ?? storeUrl.replace(/^https?:\/\//, "")}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        {home.wallet ? (
          <HomeBalance
            wallet={home.wallet}
            onOpen={() => navigate(dashboard("/orders/settlements"))}
          />
        ) : null}
        <StoreLinks storeUrl={storeUrl} share={share} />
      </div>
    </Card>
  );
}
