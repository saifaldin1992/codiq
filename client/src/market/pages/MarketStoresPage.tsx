/**
 * دليل المتاجر — shelves (recommended, top rated, fastest, most visited, top
 * sellers, new, ambassadors, near you) over a full, sortable, filterable list.
 * A search or a filter switches the page to the list alone, the way a shopper
 * who knows what he wants expects. The header's «التوصيل إلى» filters it all.
 */
import { useMemo, useState } from "react";
import {
  CircleHelp,
  Crosshair,
  LoaderCircle,
  Search,
  Store,
} from "lucide-react";
import { useMarketLocation } from "../market-location";
import { marketStoresUrl, useMarketStores } from "../use-market-stores";
import { MapDoors } from "../components/MapDoors";
import type { MarketStoreSort } from "../market-types";
import { StoreShelf } from "../components/StoreShelf";
import { StoreListRow } from "../components/StoreCards";
import { RankingSheet } from "../components/RankingSheet";
import { MarketEmptyState } from "../MarketEmptyState";
import { MoreButton } from "../components/MoreButton";
import { FollowedStoresTile } from "../components/FollowedStoresTile";
import { BusinessTypeOptions } from "@/components/BusinessTypeOptions";
import { t } from "@/i18n";
import { LoadingLine } from "@/components/ui/loading-line";
import { Notice } from "@/components/ui/notice";
import { SelectField } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";

const SORTS: { value: Exclude<MarketStoreSort, "nearest">; label: string }[] = [
  { value: "recommended", label: "المقترحة" },
  { value: "rating", label: "الأعلى تقييماً" },
  { value: "response", label: "الأسرع ردّاً" },
  { value: "views", label: "الأكثر زيارة" },
  { value: "sales", label: "الأكثر مبيعاً" },
  { value: "newest", label: "الأحدث" },
];

type Position = { lat: number; lng: number };

export function MarketStoresPage() {
  const [location] = useMarketLocation();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Exclude<MarketStoreSort, "nearest">>("recommended");
  const [verified, setVerified] = useState(false);
  const [brand, setBrand] = useState(false);
  const [type, setType] = useState("");
  const [explaining, setExplaining] = useState(false);
  const [position, setPosition] = useState<Position | null>(null);
  const [locating, setLocating] = useState<"idle" | "asking" | "denied" | "unavailable">("idle");

  const where = {
    governorate: location?.governorateKey,
    district: location?.districtId ?? undefined,
  };
  const shelf = (
    sort: MarketStoreSort,
    extra: Record<string, string | number | boolean | undefined> = {}
  ) => marketStoresUrl({ ...where, sort, limit: 10, ...extra });
  const focused = query.trim().length > 0 || verified || brand || type !== "";
  const listUrl = useMemo(
    () =>
      marketStoresUrl({
        ...where, sort, q: query.trim() || undefined, verified, brand, type, limit: 20,
      }),
    // `where` is rebuilt from these two each render
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [location?.governorateKey, location?.districtId, sort, query, verified, brand, type]
  );
  const list = useMarketStores(listUrl);

  const locate = () => {
    if (!("geolocation" in navigator)) {
      setLocating("unavailable");
      return;
    }
    setLocating("asking");
    navigator.geolocation.getCurrentPosition(
      (result) => {
        setPosition({ lat: result.coords.latitude, lng: result.coords.longitude });
        setLocating("idle");
      },
      (error) => setLocating(error.code === error.PERMISSION_DENIED ? "denied" : "unavailable"),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 }
    );
  };

  return (
    <div className="space-y-6" data-testid="market-stores">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-black text-codiq-text">المتاجر</h1>
        <Button
          variant="text"
          type="button"
          onClick={() => setExplaining(true)}
          data-testid="market-ranking-open"
        >
          <CircleHelp className="h-4 w-4" /> كيف نرتّب المتاجر؟
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <MapDoors page="stores" />
        <FollowedStoresTile />
      </div>

      <Card as="label" look="sm soft" className="flex items-center gap-2">
        <Search className="h-4 w-4 text-codiq-text-muted" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="ابحث عن متجر…"
          className="w-full bg-transparent text-sm outline-none"
          data-testid="market-stores-search"
        />
      </Card>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
        <FilterChip
          active={verified}
          onClick={() => setVerified((value) => !value)}
          testId="market-filter-verified"
        >
          موثّقة
        </FilterChip>
        <SelectField
          aria-label={t("fieldName.storeType")}
          value={type}
          onChange={(event) => setType(event.target.value)}
          fieldSize="sm"
          className="w-auto shrink-0 rounded-full font-bold"
          data-testid="market-filter-type"
        >
          <BusinessTypeOptions current="" emptyLabel={t("businessType.all")} />
        </SelectField>
        <FilterChip
          active={brand}
          onClick={() => setBrand((value) => !value)}
          testId="market-filter-brand"
        >
          علامات تجاريّة
        </FilterChip>
        {location ? (
          <Badge tone="accent" size="lg">
            {[location.governorateName, location.districtName].filter(Boolean).join(" · ")}
          </Badge>
        ) : null}
      </div>

      {!focused ? (
        <>
          <StoreShelf
            testId="market-shelf-recommended"
            title="متاجر مقترحة"
            subtitle="الأفضل أداءً مع الزبائن"
            url={shelf("recommended")}
          />
          <section className="space-y-2" data-testid="market-shelf-nearby">
            {position ? (
              <StoreShelf
                testId="market-shelf-nearest"
                title="بالقرب منك"
                subtitle="متاجر قريبة لتسريع التوصيل أو الاستلام"
                url={shelf("nearest", {
                  lat: position.lat.toFixed(5),
                  lng: position.lng.toFixed(5),
                })}
              />
            ) : (
              <Card look="md" className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-codiq-text">متاجر قريبة منك</p>
                  <p className="text-[11px] text-codiq-text-muted">
                    {locating === "denied"
                      ? "فعّل صلاحيّة الموقع من إعدادات المتصفّح ثم أعد المحاولة."
                      : locating === "unavailable"
                        ? "تعذّر تحديد موقعك، حاول مرة أخرى."
                        : "فعّل الموقع لنعرض المتاجر الأقرب إليك."}
                  </p>
                </div>
                <Button
                  size="xs"
                  type="button"
                  onClick={locate}
                  disabled={locating === "asking"}
                  data-testid="market-locate"
                >
                  {locating === "asking" ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                  ) : (
                    <Crosshair className="h-4 w-4" />
                  )}{" "}
                  تشغيل الموقع
                </Button>
              </Card>
            )}
          </section>
          <StoreShelf
            testId="market-shelf-rating"
            title="الأعلى تقييماً"
            subtitle="أعلى متوسط تقييمات من الزبائن"
            url={shelf("rating")}
          />
          <StoreShelf
            testId="market-shelf-response"
            title="الأسرع استجابة"
            subtitle="الأسرع في قبول الطلبات"
            url={shelf("response")}
          />
          <StoreShelf
            testId="market-shelf-sales"
            title="الأكثر مبيعاً هذا الشهر"
            url={shelf("sales")}
          />
          <StoreShelf testId="market-shelf-views" title="الأكثر زيارة" url={shelf("views")} />
          <StoreShelf
            testId="market-shelf-ambassadors"
            title="سفراء السوق"
            subtitle="متاجر اختارها فريق المنصّة"
            url={shelf("recommended", { ambassador: true })}
          />
          <StoreShelf testId="market-shelf-newest" title="انضمّت حديثاً" url={shelf("newest")} />
        </>
      ) : null}

      <section className="space-y-3" data-testid="market-stores-list">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-black text-codiq-text">
            {focused ? "النتائج" : "كل المتاجر"}
          </h2>
          <SelectField
            value={sort}
            onChange={(event) => setSort(event.target.value as typeof sort)}
            aria-label="رتّب حسب"
            fieldSize="sm"
            className="w-auto rounded-full font-semibold"
            data-testid="market-stores-sort"
          >
            {SORTS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </SelectField>
        </div>
        {list.failure ? (
          <Notice tone="danger" size="sm">{list.failure}</Notice>
        ) : null}
        {!list.stores && !list.failure ? (
          <LoadingLine className="py-8 text-center" />
        ) : null}
        {list.stores?.length === 0 ? (
          <MarketEmptyState
            icon={Store}
            title="لا توجد متاجر مطابقة"
            body={location ? "جرّب محافظة أخرى أو امسح البحث." : "جرّب كلمات أخرى."}
            testId="market-stores-empty"
          />
        ) : null}
        <div className="space-y-3">
          {list.stores?.map((store) => (
            <StoreListRow key={store.slug} store={store} />
          ))}
        </div>
        <MoreButton list={list} testId="market-stores-more" />
      </section>
      {explaining ? <RankingSheet onClose={() => setExplaining(false)} /> : null}
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
  testId,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  testId: string;
}) {
  return (
    <Chip on={active} onClick={onClick} data-testid={testId}>
      {children}
    </Chip>
  );
}
