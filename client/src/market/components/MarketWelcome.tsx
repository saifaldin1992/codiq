/**
 * The market's own greeting, when the owner has put no banner on the front page. Its heading is
 * two lines on a phone and its promises have one height in any font, so nothing under them moves
 * when the web font arrives.
 */
import { ShoppingBag, Sparkles, Store, Truck, Wallet } from "lucide-react";
import { Link } from "wouter";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";

export function MarketWelcome() {
  const promises = [
    { icon: ShoppingBag, text: t("market.welcome.onePlace") },
    { icon: Sparkles, text: t("market.welcome.offers") },
    { icon: Truck, text: t("market.welcome.delivery") },
    { icon: Wallet, text: t("market.welcome.cash") },
  ];
  return (
    <div className="space-y-4" data-testid="market-home-welcome">
      <section className="rounded-[28px] bg-codiq-accent p-6 text-codiq-on-fill shadow-sm">
        <p className="text-xs font-bold opacity-80">{t("market.welcome.hello")}</p>
        <h1 className="mt-2 text-2xl font-black leading-tight">
          <span className="block sm:inline">{t("market.welcome.title1")}</span>{" "}
          <span className="block sm:inline">{t("market.welcome.title2")}</span>
        </h1>
        <Link
          href="/stores"
          className="mt-5 inline-flex items-center gap-2 rounded-full bg-codiq-surface px-5 py-2.5 text-sm font-bold text-codiq-accent"
          data-testid="market-home-browse-stores"
        >
          <Store className="h-4 w-4" /> {t("market.welcome.stores")}
        </Link>
      </section>
      <ul className="grid grid-cols-2 gap-3">
        {promises.map(({ icon: Icon, text }) => (
          <Card
            as="li"
            look="sm soft"
            key={text}
            className="flex min-h-14 items-center gap-2 text-xs font-semibold text-codiq-text-secondary"
          >
            <Icon className="h-5 w-5 shrink-0 text-codiq-accent" /> {text}
          </Card>
        ))}
      </ul>
    </div>
  );
}
