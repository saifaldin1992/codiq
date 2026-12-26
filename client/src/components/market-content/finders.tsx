/** A product, or a store, of the market found by its name: for collections, malls and banners. */
import { useState } from "react";
import { FinderField, FoundList } from "@/components/platform-market-content-parts";
import { t } from "@/i18n";
import { dashboardCall as call } from "@/lib/dashboard-api";
import type { Report } from "./kit";

type FoundProduct = { id: string; name: string; store: { name: string } };
type FoundStore = { slug: string; name: string };

export function ProductPicker(props: {
  report: Report;
  onPick: (product: FoundProduct) => void;
  placeholder?: string;
  testPrefix?: string;
}) {
  const { report, testPrefix = "collection" } = props;
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<FoundProduct[]>([]);
  const search = () => {
    if (query.trim().length >= 2)
      call<{ products: FoundProduct[] }>(
        `/api/market/products?q=${encodeURIComponent(query.trim())}&limit=10`
      )
        .then((body) => setFound(body.products))
        .catch((error: Error) => report.fail(error.message));
  };
  return (
    <div className="space-y-2">
      <FinderField
        value={query}
        onChange={setQuery}
        onSearch={search}
        placeholder={props.placeholder ?? t("marketContent.addProduct")}
        testId={`${testPrefix}-product-search`}
      />
      <FoundList
        found={found}
        keyOf={(product) => product.id}
        nameOf={(product) => `${product.name} · ${product.store.name}`}
        onPick={props.onPick}
        testPrefix={`${testPrefix}-pick`}
      />
    </div>
  );
}

export function StorePicker(props: {
  report: Report;
  onPick: (store: FoundStore) => void;
  placeholder: string;
  testPrefix?: string;
}) {
  const { report, testPrefix = "mall" } = props;
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<FoundStore[]>([]);
  const search = () => {
    if (query.trim())
      call<{ stores: FoundStore[] }>(
        `/api/market/stores?q=${encodeURIComponent(query.trim())}&limit=10`
      )
        .then((body) => setFound(body.stores))
        .catch((error: Error) => report.fail(error.message));
  };
  return (
    <div className="space-y-2">
      <FinderField
        value={query}
        onChange={setQuery}
        onSearch={search}
        placeholder={props.placeholder}
        testId={`${testPrefix}-store-search`}
      />
      <FoundList
        found={found}
        keyOf={(store) => store.slug}
        nameOf={(store) => store.name}
        onPick={props.onPick}
        testPrefix={`${testPrefix}-pick`}
      />
    </div>
  );
}
