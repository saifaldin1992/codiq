/**
 * The merchant's products list (the «list» mode of the catalog): its count, the search box, the
 * ل-10 filters and view menu, and the cards. Moved out of manager.tsx, which still owns the state
 * and the calls; this file only lays the list out.
 */
import type { ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { SearchCapped } from "@/components/SearchCapped";
import type { ListEnd } from "@/lib/paged-list";
import { AppliedFiltersChip, ListViewMenu } from "@/components/ui/list-prefs";
import type { ListPrefs } from "@/lib/list-prefs";
import { t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";
import { ProductsEmpty } from "./empty";
import {
  NO_FILTERS,
  PRODUCT_FIELDS,
  PRODUCT_STATUSES,
  filterCount,
  type ProductField,
  type ProductFilters,
  type ProductStatus,
} from "./list-filters";
import { type Category, type Product, SHORT_QUERY_MESSAGE } from "./shared";
import { SelectField, TextField } from "@/components/ui/field";
import { Card } from "@/components/ui/card";

type ProductListProps = {
  products: Product[];
  categories: Category[];
  activeQuery: string;
  searching: boolean;
  tooShort: boolean;
  listFilter: string;
  setListFilter: (value: string) => void;
  filters: ProductFilters;
  setFilters: (filters: ProductFilters) => void;
  prefs: ListPrefs<ProductField>;
  onRefresh: () => void;
  more: ListEnd;
  loadingMore: boolean;
  onLoadMore: (after: string) => void;
  renderCard: (product: Product) => ReactNode;
};

function countLine({ products, activeQuery, filters }: ProductListProps) {
  const count = products.length;
  if (activeQuery) return t("catalogList.countQuery", { count, query: activeQuery });
  if (filterCount(filters, "")) return t("catalogList.countFiltered", { count });
  return t("catalogList.count", { count });
}

function SearchRow(props: ProductListProps) {
  const { listFilter, setListFilter } = props;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm font-bold text-codiq-text-secondary" data-testid="product-list-count">
        {countLine(props)}
        {props.searching ? (
          <span className="ms-2 text-xs font-semibold text-codiq-text-muted">
            {t("catalogList.searching")}
          </span>
        ) : null}
      </p>
      <div className="flex w-full items-center gap-2 sm:w-auto">
        <TextField
          aria-label={t("catalogList.searchLabel")}
          data-testid="product-list-filter"
          value={listFilter}
          onChange={(event) => setListFilter(event.target.value)}
          placeholder={t("catalogList.searchPlaceholder")}
          fieldSize="sm"
          className="min-w-0 flex-1 sm:w-52 sm:flex-none"
        />
        {listFilter ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => setListFilter("")}>
            {t("catalogList.clearSearch")}
          </Button>
        ) : null}
        <Button type="button" variant="outline" size="sm" onClick={props.onRefresh}>
          <RefreshCw className="ml-1 h-3.5 w-3.5" />
          {t("catalogList.refresh")}
        </Button>
      </div>
    </div>
  );
}

function FilterRow(props: ProductListProps) {
  const { filters, setFilters, categories } = props;
  const set = (patch: Partial<ProductFilters>) => setFilters({ ...filters, ...patch });
  const clearAll = () => {
    setFilters(NO_FILTERS);
    props.setListFilter("");
  };
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="product-list-filters">
      <SelectField
        className="w-auto"
        aria-label={t("catalogList.category")}
        data-testid="product-filter-category"
        value={filters.categoryId}
        onChange={(event) => set({ categoryId: event.target.value })}
        fieldSize="sm"
      >
        <option value="">{t("catalogList.anyCategory")}</option>
        {categories.map((category) => (
          <option key={category.id} value={category.id}>
            {category.name}
          </option>
        ))}
      </SelectField>
      <SelectField
        className="w-auto"
        aria-label={t("catalogList.status")}
        data-testid="product-filter-status"
        value={filters.status}
        onChange={(event) => set({ status: event.target.value as ProductStatus | "" })}
        fieldSize="sm"
      >
        <option value="">{t("catalogList.anyStatus")}</option>
        {PRODUCT_STATUSES.map((status) => (
          <option key={status} value={status}>
            {t(`catalogList.status.${status}` as MessageKey)}
          </option>
        ))}
      </SelectField>
      <label className="flex items-center gap-1.5 text-xs font-semibold text-codiq-text">
        <input
          type="checkbox"
          data-testid="product-filter-low-stock"
          checked={filters.lowStock}
          onChange={(event) => set({ lowStock: event.target.checked })}
          className="h-4 w-4 accent-codiq-accent"
        />
        {t("catalogList.lowStock")}
      </label>
      <ListViewMenu prefs={props.prefs} columns={PRODUCT_FIELDS} legend="catalogList.cardFields" />
      <AppliedFiltersChip count={filterCount(filters, props.activeQuery)} onClear={clearAll} />
    </div>
  );
}

export function ProductListSection(props: ProductListProps) {
  const { products } = props;
  const narrowed = filterCount(props.filters, props.activeQuery) > 0;
  const clearAll = () => {
    props.setFilters(NO_FILTERS);
    props.setListFilter("");
  };
  return (
    <div className="space-y-3">
      <SearchRow {...props} />
      <FilterRow {...props} />
      {/* PG-6: the floor the server's schema enforces, said on the client so a single
      character never becomes a 400 the merchant has to read. */}
      {props.tooShort ? (
        <Card
          look="xl"
          data-testid="product-search-min-length"
          className="text-sm text-codiq-text-muted"
        >
          {SHORT_QUERY_MESSAGE}
        </Card>
      ) : (
        <>
          {products.map(props.renderCard)}
          {!products.length ? <ProductsEmpty filtered={narrowed} onClear={clearAll} /> : null}
          <SearchCapped on={props.more.searchCapped} />
          <LoadMoreButton
            cursor={props.more.nextCursor}
            busy={props.loadingMore}
            onLoad={props.onLoadMore}
            testId="products-more"
          />
        </>
      )}
    </div>
  );
}
