/**
 * The market's frame: a sticky header (brand, «التوصيل إلى», search) and a
 * bottom tab bar — the shape of a shopping app on a phone, centred on a wider
 * screen rather than stretched across it.
 */
import { useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { MessagesLink } from "./components/MessageButtons";
import {
  Bell,
  ChevronDown,
  MapPin,
  Search,
} from "lucide-react";
import { useUnreadCount } from "./use-unread-count";
import { useShopper } from "./market-shopper";
import { LocationPicker } from "./LocationPicker";
import { useMarketLocation } from "./market-location";
import { useMarketCart } from "./market-cart";
import { PhotoPickerButton } from "./components/PhotoPickerButton";
import { setPendingPhoto } from "./market-photo";
import { LOCALE } from "@/lib/locale";
import { BrandLogo } from "@/components/BrandLogo";
import { PageBoundary } from "@/components/ErrorBoundary";
import { useWebManifest } from "@/lib/web-manifest";
import { boxLook } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { sectionIcon } from "@/components/ui/section-icon";

const TABS = [
  { href: "/", label: "الرئيسية", icon: sectionIcon("house"), testId: "home" },
  { href: "/stores", label: "المتاجر", icon: sectionIcon("storefront"), testId: "stores" },
  { href: "/categories", label: "الفئات", icon: sectionIcon("squares-four"), testId: "categories" },
  { href: "/cart", label: "السلة", icon: sectionIcon("shopping-bag"), testId: "cart" },
  { href: "/account", label: "حسابي", icon: sectionIcon("user"), testId: "account" },
] as const;

function isActive(tab: string, location: string) {
  return tab === "/" ? location === "/" : location === tab || location.startsWith(`${tab}/`);
}

export function MarketShell({ children }: { children: ReactNode }) {
  const [location, navigate] = useLocation();
  const [marketLocation, setMarketLocation] = useMarketLocation();
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState("");
  const cart = useMarketCart();
  const unread = useUnreadCount();
  const { shopper } = useShopper();
  useWebManifest("/market.webmanifest"); // ت-7: «كودك ماركت» on the home screen

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const q = query.trim();
    if (q) navigate(`/search?q=${encodeURIComponent(q)}`);
  };

  return (
    <div
      className="min-h-screen bg-codiq-canvas text-codiq-text"
      data-testid="market-shell"
    >
      <div className="mx-auto flex min-h-screen w-full max-w-[560px] flex-col bg-codiq-canvas">
        <header className="sticky top-0 z-30 space-y-3 border-b border-codiq-border bg-codiq-surface px-4 pb-3 pt-4">
          <div className="flex items-center justify-between gap-3">
            {/* One line in any font: a name that wrapped made the page jump when ours arrived. */}
            <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
              <Link
                href="/"
                className="flex items-center gap-2 font-bold text-codiq-text"
                data-testid="market-brand"
              >
                <BrandLogo className="h-7" />
                ماركت
              </Link>
              {shopper ? (
                <Link
                  href="/notifications"
                  aria-label={unread ? `الإشعارات، ${unread} غير مقروء` : "الإشعارات"}
                  className="relative rounded-full p-1.5 text-codiq-text-secondary"
                  data-testid="market-bell"
                >
                  <Bell className="h-5 w-5" />
                  {unread ? (
                    <span
                      className="absolute -left-1 -top-0.5 min-w-4 rounded-full bg-codiq-danger px-1 text-center text-[9px] font-black leading-4 text-codiq-on-fill"
                      data-testid="market-bell-badge"
                    >
                      {unread > 99 ? "99+" : unread.toLocaleString(LOCALE)}
                    </span>
                  ) : null}
                </Link>
              ) : null}
              {shopper ? <MessagesLink /> : null}
            </div>
            <Button
              variant="tertiary"
              size="xs"
              type="button"
              onClick={() => setPicking(true)}
              className="min-w-0 shrink"
              data-testid="market-location-button"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-codiq-accent" />
              <span className="truncate">
                <span className={shopper ? "sr-only" : ""}>التوصيل إلى: </span>
                {marketLocation
                  ? [marketLocation.governorateName, marketLocation.districtName]
                      .filter(Boolean)
                      .join(" · ")
                  : "اختر محافظتك"}
              </span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0" />
            </Button>
          </div>
          <form onSubmit={submitSearch} role="search">
            <label className={`${boxLook} flex items-center gap-2 rounded-2xl bg-codiq-surface-sunken px-3 py-2.5`}>
              <Search className="h-4 w-4 text-codiq-text-muted" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                type="search"
                enterKeyHint="search"
                placeholder="ابحث عن منتج، علامة، متجر…"
                aria-label="بحث"
                className="w-full bg-transparent text-sm outline-none"
                data-testid="market-search-input"
              />
              <PhotoPickerButton
                onPick={(file) => {
                  setPendingPhoto(file);
                  navigate(`/search/image?t=${Date.now()}`);
                }}
              />
            </label>
          </form>
        </header>

        <main className="flex-1 px-4 pb-28 pt-4">
          <PageBoundary>{children}</PageBoundary>
        </main>

        <nav
          aria-label="التنقّل الرئيسيّ"
          className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[560px] border-t border-codiq-border bg-codiq-surface pb-[env(safe-area-inset-bottom)]"
        >
          <ul className="grid grid-cols-5">
            {TABS.map((tab) => {
              const active = isActive(tab.href, location);
              const Icon = tab.icon;
              return (
                <li key={tab.href}>
                  <Link
                    href={tab.href}
                    aria-current={active ? "page" : undefined}
                    data-testid={`market-tab-${tab.testId}`}
                    className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold ${active ? "text-codiq-accent" : "text-codiq-text-muted"}`}
                  >
                    <span className="relative">
                      <Icon className="h-6 w-6" />
                      {tab.testId === "cart" && cart && cart.count > 0 ? (
                        <span
                          className="absolute -left-2 -top-1.5 min-w-4 rounded-full bg-codiq-danger px-1 text-center text-[9px] font-black leading-4 text-codiq-on-fill"
                          data-testid="market-cart-badge"
                        >
                          {cart.count > 99 ? "99+" : cart.count.toLocaleString(LOCALE)}
                        </span>
                      ) : null}
                    </span>
                    {tab.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
      {picking ? (
        <LocationPicker
          current={marketLocation}
          onPick={setMarketLocation}
          onClose={() => setPicking(false)}
        />
      ) : null}
    </div>
  );
}
