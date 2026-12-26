import { CircleAlert, RefreshCw, ScanBarcode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { LoadingSkeleton } from "@/components/ui/skeleton";
import { t } from "@/i18n";
import { ProductCard } from "./ProductCard";
import { SHORT_QUERY_MESSAGE } from "./shared";
import type { TillView } from "./use-till";

/** The scan box and what it finds. */
export function Products({ till }: { till: TillView }) {
  const { products, catalogError, filtered, searchSource, addLine } = till;
  return (
    <section className="min-w-0 flex-1">
      <ScanBox till={till} />
      <CodeMissing till={till} />

      {products === null && !catalogError && <LoadingSkeleton label="جارٍ تحميل المنتجات…" boxed />}
      <CatalogFailed till={till} />
      <NothingFound till={till} />

      {/* `data-search-source` carries no pixels and no copy — it is how
                the acceptance suites tell «the server answered» from «the
                snapshot did», which is the whole claim of this change. */}
      <div
        data-testid="till-grid"
        data-search-source={searchSource}
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3"
      >
        {filtered.map((product) => (
          <ProductCard key={product.id} product={product} onAdd={addLine} />
        ))}
      </div>
    </section>
  );
}

function ScanBox({ till: { scanRef, search, setSearch, scanned } }: { till: TillView }) {
  return (
    <div className="relative mb-4">
      <ScanBarcode className="pointer-events-none absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-codiq-text-muted" />
      <Input
        ref={scanRef}
        data-testid="till-scan"
        autoFocus
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          scanned();
        }}
        placeholder="امسح الباركود أو ابحث بالاسم أو رمز المنتج…"
        className="h-14 rounded-2xl border-codiq-field-line bg-codiq-surface ps-12 text-lg font-semibold shadow-[0_16px_44px_color-mix(in_srgb,var(--codiq-shade)_5.5%,transparent)]"
        autoComplete="off"
      />
    </div>
  );
}

/** ق-520: the scanned code no product has. */
function CodeMissing({ till: { missing } }: { till: TillView }) {
  if (!missing) return null;
  const words = missing.asked ? "till.codeMissing" : "till.codeNotHeld";
  return (
    <Notice tone="danger" testId="till-scan-missing" className="mb-4 text-base font-bold">
      {t(words, { code: missing.code })}
    </Notice>
  );
}

function CatalogFailed({ till: { catalogError, reloadCatalog } }: { till: TillView }) {
  return (
    catalogError && (
      <div className="rounded-2xl bg-codiq-danger-soft p-5 text-sm font-semibold text-codiq-danger">
        <p className="flex items-center gap-2">
          <CircleAlert className="h-4 w-4 shrink-0" /> {catalogError}
        </p>
        <Button
          variant="outline"
          size="sm"
          data-testid="till-catalog-retry"
          className="mt-4 gap-2"
          onClick={reloadCatalog}
        >
          <RefreshCw className="h-4 w-4" /> إعادة المحاولة
        </Button>
      </div>
    )
  );
}

function NothingFound({ till: { products, tooShort, filtered, needle } }: { till: TillView }) {
  if (products === null) return null;
  return (
    <>
      {/* PG-6: the floor the server's schema enforces, said here so a
                single character is never a 400 in the cashier's console. */}
      {tooShort && (
        <p
          data-testid="till-search-min-length"
          className="rounded-[24px] bg-codiq-surface p-7 text-sm text-codiq-text-muted"
        >
          {SHORT_QUERY_MESSAGE}
        </p>
      )}
      {!tooShort && filtered.length === 0 && (
        <p className="rounded-[24px] bg-codiq-surface p-7 text-sm text-codiq-text-muted">
          {needle ? `لا نتائج لـ «${needle}».` : "لا منتجات منشورة في هذا المتجر بعد."}
        </p>
      )}
    </>
  );
}
