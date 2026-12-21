/**
 * Ideas study م-6 — the storefront's tab bar on phones: home, products, cart (with its count)
 * and the account. Fixed to the bottom under `md`, gone above it, where the header already
 * holds all four. The shell pads its own bottom by the bar's height so the footer's last line
 * is never under it.
 */
import { Link, useLocation } from "wouter";
import { House, LayoutGrid, ShoppingCart, UserRound, type LucideIcon } from "lucide-react";
import { t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";

type Tab = { key: MessageKey; href: string; icon: LucideIcon; current: boolean; badge?: number };

export function StorefrontBottomNav({
  slug,
  cartCount,
  signedIn,
}: {
  slug: string;
  cartCount: number;
  signedIn: boolean;
}) {
  const [location] = useLocation();
  const root = `/store/${slug}`;
  const under = (path: string) => location === path || location.startsWith(`${path}/`);
  const tabs: Tab[] = [
    { key: "storefront.nav.home", href: root, icon: House, current: location === root },
    {
      key: "storefront.nav.products",
      href: `${root}/products`,
      icon: LayoutGrid,
      current: under(`${root}/products`) || under(`${root}/categories`),
    },
    {
      key: "storefront.nav.cart",
      href: `${root}/cart`,
      icon: ShoppingCart,
      current: under(`${root}/cart`) || under(`${root}/checkout`),
      badge: cartCount,
    },
    {
      key: "storefront.nav.account",
      href: `${root}/account/${signedIn ? "orders" : "login"}`,
      icon: UserRound,
      current: under(`${root}/account`),
    },
  ];
  return (
    <nav
      aria-label={t("storefront.nav.label")}
      data-testid="storefront-bottom-nav"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--storefront-border)] bg-[var(--storefront-surface)] pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid grid-cols-4">
        {tabs.map(({ key, href, icon: Icon, current, badge }) => (
          <li key={key}>
            <Link
              href={href}
              aria-current={current ? "page" : undefined}
              data-testid={`bottom-nav-${key.split(".").pop()}`}
              className={`relative flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${current ? "text-[var(--storefront-accent)]" : "text-[var(--storefront-muted)]"}`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              {t(key)}
              {badge ? (
                <span className="absolute right-1/2 top-1.5 grid h-4 min-w-4 translate-x-4 place-items-center rounded-full bg-[var(--storefront-accent)] px-1 text-[10px] font-black text-codiq-on-fill">
                  {badge}
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
