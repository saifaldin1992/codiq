/**
 * The market's front page, block by block in the owner's order (GET
 * /market/home). Banners, categories, collections and malls arrive resolved
 * in that one answer; product and store shelves fetch their own lists in
 * parallel; «شاهدته مؤخراً» and «مقترح لك» are built from this browser's own
 * history and stay hidden until there is one.
 */
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { Building2, ChevronLeft, Percent, Sparkles } from "lucide-react";
import { marketGet } from "../market-api";
import { useShopper } from "../market-shopper";
import { CampaignCards } from "../components/CampaignCards";
import { useMarketLocation } from "../market-location";
import { marketStoresUrl } from "../use-market-stores";
import { queryString } from "../use-market-list";
import { readRecentProducts } from "../market-products";
import { BannerCarousel, type MarketBanner } from "../components/BannerCarousel";
import { ProductShelf } from "../components/ProductShelf";
import { StoreShelf } from "../components/StoreShelf";
import { ReelsShelf } from "../components/ReelBits";
import { MallLogos } from "../components/MallLogos";
import { MarketWelcome } from "../components/MarketWelcome";
import { quietPosition, type LatLng } from "../market-geo";
import { Card } from "@/components/ui/card";
import { MapDoors } from "@/market/components/MapDoors";
import { num } from "@/lib/locale";

type Collection = {
  slug: string;
  kind: string;
  title: string;
  subtitle: string | null;
  headlineDiscountPercent: number | null;
  endsAt: string | null;
  products: number;
};
type Mall = {
  slug: string;
  name: string;
  description: string | null;
  stores: number;
  logos: { slug: string; name: string; logoUrl: string | null }[];
};
type Section = {
  id: string;
  kind: string;
  title: string | null;
  config: Record<string, unknown>;
  banners?: MarketBanner[];
  categories?: { slug: string; name: string }[];
  collections?: Collection[];
  malls?: Mall[];
};

const PRODUCT_KEYS = [
  "sort",
  "period",
  "category",
  "discount",
  "sellsFast",
  "preorder",
  "collection",
] as const;

export function MarketHomePage() {
  const [sections, setSections] = useState<Section[] | null>(null);
  const [failure, setFailure] = useState(false);
  const [location] = useMarketLocation();
  const recent = useMemo(() => readRecentProducts(), []);
  const { shopper } = useShopper();

  // Before the page is laid out: on a slow line its content is asked for ahead of its fonts.
  useLayoutEffect(() => {
    marketGet<{ sections: Section[] }>("/api/market/home")
      .then((body) => setSections(body.sections))
      .catch(() => setFailure(true));
  }, []);
  const hasHero = sections?.some(
    (section) => section.kind === "banners" && (section.banners?.length ?? 0) > 0
  );

  // ق-383: a shelf shows once the one above it is known, so nothing already on screen jumps.
  return (
    <div className="space-y-6 [&>[data-waiting]~*]:hidden" data-testid="market-home">
      <CampaignCards />
      {failure || (sections && !hasHero) ? <MarketWelcome /> : null}
      {sections?.map((section) => {
        const all = (href: string) => (
          <Link href={href} className="text-xs font-bold text-codiq-accent">
            عرض الكل
          </Link>
        );
        switch (section.kind) {
          case "banners":
            return (
              <BannerCarousel
                key={section.id}
                banners={section.banners ?? []}
                testId={`market-home-banners-${String(section.config.placement)}`}
              />
            );
          case "categories":
            return section.categories?.length ? (
              <section key={section.id} className="space-y-2" data-testid="market-home-categories">
                <div className="flex items-end justify-between">
                  <h2 className="text-base font-black text-codiq-text">
                    {section.title ?? "الفئات"}
                  </h2>
                  {all("/categories")}
                </div>
                <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
                  {section.categories.map((category) => (
                    <Card
                      as={Link}
                      look="sm soft"
                      key={category.slug}
                      href={`/c/${category.slug}`}
                      className="w-36 shrink-0 truncate text-center text-xs font-bold"
                    >
                      {category.name}
                    </Card>
                  ))}
                </div>
              </section>
            ) : null;
          case "products": {
            const params: Record<string, string | boolean | undefined> = {
              limit: "10",
              deliverTo: undefined,
            };
            for (const key of PRODUCT_KEYS) {
              const value = section.config[key];
              if (value !== undefined) params[key] = value as string | boolean;
            }
            const target = section.config.section
              ? `/section/${String(section.config.section)}`
              : null;
            return (
              <ProductShelf
                key={section.id}
                testId={`market-home-products-${section.id}`}
                title={section.title ?? ""}
                url={`/api/market/products?${queryString(params)}`}
                action={target ? all(target) : undefined}
              />
            );
          }
          case "stores":
            return (
              <StoreShelf
                key={section.id}
                testId={`market-home-stores-${section.id}`}
                title={section.title ?? ""}
                url={marketStoresUrl({
                  governorate: location?.governorateKey,
                  district: location?.districtId ?? undefined,
                  sort: String(section.config.sort ?? "recommended"),
                  ambassador: section.config.ambassador === true,
                  limit: 10,
                })}
                action={all("/stores")}
              />
            );
          case "collections":
            return section.collections?.length ? (
              <section key={section.id} className="space-y-2" data-testid="market-home-collections">
                <h2 className="text-base font-black text-codiq-text">{section.title}</h2>
                <div className="-mx-4 flex gap-3 overflow-x-auto px-4 [scrollbar-width:none]">
                  {section.collections.map((collection) => (
                    <Card
                      as={Link}
                      look="md"
                      key={collection.slug}
                      href={`/collection/${collection.slug}`}
                      className="w-[220px] shrink-0 space-y-1"
                      data-testid={`market-home-collection-${collection.slug}`}
                    >
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-codiq-accent-soft text-codiq-accent-on-soft">
                        {collection.kind === "discount" ? (
                          <Percent className="h-4 w-4" />
                        ) : (
                          <Sparkles className="h-4 w-4" />
                        )}
                      </span>
                      <p className="text-sm font-black text-codiq-text">
                        {collection.title}
                      </p>
                      <p className="text-[11px] text-codiq-text-muted">
                        {collection.headlineDiscountPercent
                          ? `خصومات لحدّ ${num(collection.headlineDiscountPercent)}% · `
                          : ""}
                        {num(collection.products)} منتج
                      </p>
                    </Card>
                  ))}
                </div>
              </section>
            ) : null;
          case "malls":
            return section.malls?.length ? (
              <section key={section.id} className="space-y-2" data-testid="market-home-malls">
                <h2 className="text-base font-black text-codiq-text">{section.title}</h2>
                <div className="-mx-4 flex gap-3 overflow-x-auto px-4 [scrollbar-width:none]">
                  {section.malls.map((mall) => (
                    <Card
                      as={Link}
                      look="md"
                      key={mall.slug}
                      href={`/mall/${mall.slug}`}
                      className="w-[200px] shrink-0 space-y-2"
                    >
                      <p className="flex items-center gap-1 text-sm font-black text-codiq-text">
                        <Building2 className="h-4 w-4 text-codiq-accent" /> {mall.name}
                      </p>
                      <MallLogos logos={mall.logos} />
                      <p className="text-[11px] text-codiq-text-muted">
                        {num(mall.stores)} متجر
                      </p>
                    </Card>
                  ))}
                </div>
              </section>
            ) : null;
          case "recently_viewed":
            return recent.length ? (
              <ProductShelf
                key={section.id}
                testId="market-home-recent"
                title={section.title ?? "شاهدته مؤخراً"}
                url={`/api/market/products?${queryString({ ids: recent.slice(0, 24).join(","), limit: 24 })}`}
              />
            ) : null;
          case "for_you":
            return recent.length ? (
              <ProductShelf
                key={section.id}
                testId="market-home-for-you"
                title={section.title ?? "مقترح لك"}
                url={`/api/market/products?${queryString({ relatedTo: recent.slice(0, 10).join(","), limit: 10 })}`}
              />
            ) : null;
          default:
            return null;
        }
      })}
      {sections ? <ReelsShelf title="ريلز" /> : null}
      {sections ? <NearbyShelf /> : null}
      {sections && shopper ? (
        <StoreShelf
          testId="market-home-purchased-from"
          title="اشتريت منها"
          subtitle="المتاجر التي طلبت منها سابقاً"
          url="/api/market/me/purchased-from"
        />
      ) : null}
      {sections && shopper ? (
        <StoreShelf
          testId="market-home-followed"
          title="متاجر تتابعها"
          url="/api/market/favourites/stores?limit=10"
          action={
            <Link
              href="/favourites?tab=stores"
              className="text-xs font-bold text-codiq-accent"
            >
              عرض الكل
            </Link>
          }
        />
      ) : null}
      {sections ? (
        <Card
          as={Link}
          look="md"
          href="/categories"
          className="flex items-center justify-between text-sm font-bold text-codiq-text"
        >
          تصفّح كل الفئات <ChevronLeft className="h-4 w-4" />
        </Card>
      ) : null}
    </div>
  );
}

/**
 * Marketplace M11: «قريبة منك» on the front page — only when the browser
 * already allows the position (no prompt here; the stores page and the map ask).
 * Without it, two doors: the map and «على طريقك».
 */
function NearbyShelf() {
  const [position, setPosition] = useState<LatLng | null>(null);
  useEffect(() => {
    void quietPosition().then(setPosition);
  }, []);
  return (
    <section className="space-y-3" data-testid="market-home-nearby">
      {position ? (
        <StoreShelf
          testId="market-home-nearest"
          title="قريبة منك"
          url={marketStoresUrl({
            sort: "nearest",
            lat: position.lat.toFixed(5),
            lng: position.lng.toFixed(5),
            limit: 10,
          })}
          action={
            <Link href="/map" className="text-xs font-bold text-codiq-accent">
              الخريطة
            </Link>
          }
        />
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <MapDoors page="home" />
      </div>
    </section>
  );
}
