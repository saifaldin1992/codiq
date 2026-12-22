/** ق-382 — the two doors to the map, side by side: every store, and those on the shopper's way. */
import { Map as MapIcon, Navigation, type LucideIcon } from "lucide-react";
import { Link } from "wouter";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";

function Door(props: { href: string; icon: LucideIcon; label: string; testId: string }) {
  const { icon: Icon, label, testId, href } = props;
  const look = "flex items-center gap-2 text-sm font-bold text-codiq-text";
  return (
    <Card as={Link} look="md" href={href} className={look} data-testid={testId}>
      <Icon className="h-5 w-5 text-codiq-accent" /> {label}
    </Card>
  );
}

/** Two cells of the page's grid. `page` names it for the tests: `market-home-map`. */
export function MapDoors({ page }: { page: "home" | "stores" }) {
  const id = `market-${page}`;
  return (
    <>
      <Door href="/map" icon={MapIcon} label={t("marketMap.stores")} testId={`${id}-map`} />
      <Door href="/route" icon={Navigation} label={t("marketMap.route")} testId={`${id}-route`} />
    </>
  );
}
