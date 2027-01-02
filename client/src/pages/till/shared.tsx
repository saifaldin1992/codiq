/**
 * The till — shared. Split verbatim from TillPage.tsx (review batch 8, ت-١);
 * TillPage.tsx re-exports what it always exported.
 */
// PG-6 (ق-74): the ONE place a copy of `codiq_ar_normalize_v2` is unavoidable.
// `pnpm search:mirror` runs 76 strings through this file and through the SQL
// function and fails on the first byte of difference, so the offline answer and
// the online answer fold «قميص» the same way. Never write a second normalizer.
import { useRef, type ReactNode } from "react";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { integerPart } from "@/lib/whole-number";
import { livePriceIqd, type PriceCut } from "@shared/merchant/live-price";
import { normalizeArabicV2 } from "@shared/search/arabic-normalize";
import type { QueueRecord, getTillQueue } from "@/lib/till-queue";
import { LOCALE } from "@/lib/locale";

export type TillQueue = ReturnType<typeof getTillQueue>;

export type PosDevice = {
  id: string;
  label: string;
  deviceShort: string;
  revokedAt: string | null;
  lastSeenAt: string | null;
  createdAt: string;
};

/** GET …/pos/devices — the devices, and who this session is (`seller`). */
export type DevicesReply = {
  devices: PosDevice[];
  seller?: { kind: string; id: string };
  month?: FullMonth | null;
};

/** ق-560: the month's sales are all made: today still sells, or no new sale until the next one. */
export type FullMonth = { closed: boolean; limit: number; next: string | null };

export type CatalogVariant = {
  id: string;
  sku: string;
  name: string;
  priceIqd: number;
  stockQuantity: number;
  isDefault: boolean;
  isActive: boolean;
};

export type CatalogProduct = {
  id: string;
  sku: string;
  name: string;
  isActive: boolean;
  digitalKind?: string | null;
  /** ق-557: what runs now or later; a copy kept before it has none. */
  cuts?: PriceCut[];
  variants: CatalogVariant[];
};

/** What the store sells this option at, at this moment. */
export const priceNow = (product: CatalogProduct, variant: CatalogVariant) =>
  livePriceIqd(variant.priceIqd, product.cuts);

export type CartLine = {
  variantId: string;
  productName: string;
  variantName: string;
  sku: string;
  unitPriceIqd: number;
  quantity: number;
};

type Shortfall = { variantId: string; shortfallQty: number };

/** orderNumber is null while the sale is queued locally («بانتظار المزامنة»). */
export type DoneSale = {
  orderNumber: string | null;
  replayed: boolean;
  shortfalls: (Shortfall & { label: string })[];
  totalIqd: number;
  changeDue: number;
  queuedAt: number | null;
  /** The sale as it is kept, for its paper. */
  record: QueueRecord;
};

export const money = new Intl.NumberFormat(LOCALE);

/** IQD notes in circulation — the amounts a cashier is actually handed. */
export const QUICK_NOTES = [1000, 5000, 10000, 25000, 50000];

/**
 * PG-6 (ق-74) — the till searches the SERVER when it can and its own snapshot
 * when it cannot, and the cashier is never told which.
 *
 * The snapshot (ق-142) is capped at 5×100 rows, so a shop with 3,000 products
 * used to report «no results» for everything past row 500 even with a perfect
 * connection. `GET /merchant/stores/:slug/pos/products?q=` sees the whole
 * catalog. But the snapshot is not an optimisation to be replaced — it is why
 * the till still sells during a power cut, so it stays the FALLBACK on every
 * failure: a refused request, a 4xx, a dead server, a cut cable. The grid
 * silently becomes the offline filter and the sale goes through.
 *
 * NOTHING on that path logs. `pos-offline.browser-acceptance.mjs` fails the run
 * on a console error, and rightly: a till that logs while «working» is one blip
 * away from not working.
 */
export const SEARCH_DEBOUNCE_MS = 250;

export const SHORT_QUERY_MESSAGE = "أدخل حرفين على الأقل للبحث.";

/** The snapshot filter — the offline answer, folded by the mirrored normalizer. */
export function matchesNeedle(product: CatalogProduct, needle: string): boolean {
  return (
    normalizeArabicV2(product.name).includes(needle) ||
    normalizeArabicV2(product.sku).includes(needle) ||
    product.variants.some(
      (variant) =>
        normalizeArabicV2(variant.name).includes(needle) ||
        normalizeArabicV2(variant.sku).includes(needle)
    )
  );
}

/** isActive=false is the merchant's explicit «لا يُباع»; codes are sold online alone (ق-426). */
export function sellableSlice(products: CatalogProduct[]): CatalogProduct[] {
  return products
    .filter((product) => product.isActive && product.digitalKind !== "codes")
    .map((product) => ({
      ...product,
      variants: product.variants.filter((variant) => variant.isActive),
    }))
    .filter((product) => product.variants.length > 0);
}

export { dashboardFetch as api } from "@/lib/dashboard-api";

/** Digits only, accepting Arabic-Indic keyboards (٠١٢٣٤٥٦٧٨٩ / ۰-۹). */
export function parseIqd(text: string): number {
  // A typed «.» or «٫» starts a fraction: «5000.00» is 5000, not 500000.
  const ascii = integerPart(text).replace(/\D/g, "");
  if (!ascii) return 0;
  const value = Number(ascii);
  return Number.isSafeInteger(value) ? value : 0;
}

/**
 * Arabic counts change the noun: 1 and 2 have their own forms, 3–10 take the plural, 11+ return to
 * the singular.
 */
export function piecesPhrase(count: number): string {
  if (count === 1) return "قطعة واحدة";
  if (count === 2) return "قطعتين";
  if (count <= 10) return `${money.format(count)} قطع`;
  return `${money.format(count)} قطعة`;
}

export { lineName as lineLabel } from "@/lib/line-name";

export const timeFormat = new Intl.DateTimeFormat(LOCALE, { hour: "2-digit", minute: "2-digit" });

export const DAY_MS = 24 * 60 * 60 * 1000;

/** Same count grammar as piecesPhrase, for queued sales. */
export function salesPhrase(count: number): string {
  if (count === 1) return "بيعة واحدة";
  if (count === 2) return "بيعتين";
  if (count <= 10) return `${money.format(count)} بيعات`;
  return `${money.format(count)} بيعة`;
}

/** «منذ …» age of the catalog snapshot the offline till is selling from. */
export function relativeAge(from: number): string {
  const minutes = Math.floor((Date.now() - from) / 60_000);
  if (minutes < 1) return "منذ لحظات";
  if (minutes === 1) return "منذ دقيقة";
  if (minutes === 2) return "منذ دقيقتين";
  if (minutes < 60)
    return minutes <= 10
      ? `منذ ${money.format(minutes)} دقائق`
      : `منذ ${money.format(minutes)} دقيقة`;
  const hours = Math.floor(minutes / 60);
  if (hours === 1) return "منذ ساعة";
  if (hours === 2) return "منذ ساعتين";
  if (hours < 24)
    return hours <= 10 ? `منذ ${money.format(hours)} ساعات` : `منذ ${money.format(hours)} ساعة`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "منذ يوم";
  if (days === 2) return "منذ يومين";
  return days <= 10 ? `منذ ${money.format(days)} أيام` : `منذ ${money.format(days)} يوماً`;
}

/**
 * ق-479: a product removed since is recorded all the same. VARIANT_NOT_FOUND is one the till may
 * not sell any more (it sells codes now), or a sale kept by an older till without its name.
 */
export function failureHint(record: QueueRecord): string {
  if (record.lastError?.code === "VARIANT_NOT_FOUND")
    return "أحد منتجاتها لم يعد يُباع في الكاشير. سجّل البيعة على منتج آخر من الكاشير.";
  return record.lastError?.message ?? "تعذر إتمام العملية.";
}

/**
 * Whoever is signed in owns the sales rung from now on, and only their own
 * queued sales are sent under this session (till-queue `ownerKey`).
 */
export function adoptSeller(
  queue: ReturnType<typeof getTillQueue>,
  seller: { kind: string; id: string } | undefined
) {
  if (!seller) return;
  const ownerKey = `${seller.kind}:${seller.id}`;
  queue.setActiveOwner(ownerKey);
  void queue.saveOwner(ownerKey);
}

/** Sales another user rang on this device wait for that user, and the cashier is told so. */
export function OthersWaitingBanner({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <div
      data-testid="till-queue-others"
      className="border-b border-codiq-border bg-codiq-surface px-4 py-2.5 text-center text-sm font-bold text-codiq-text-secondary"
    >
      يحفظ هذا الجهاز {salesPhrase(count)} سجّلها مستخدم آخر — تُرسَل باسمه حين يسجّل دخوله هنا.
    </div>
  );
}

const CARD = "w-full rounded-[26px] bg-codiq-surface";
/** Each dialog's box, as it was when the five were written by hand. */
const PANELS = {
  chooser: `${CARD} max-w-[420px] p-7`,
  cash: `${CARD} max-w-[440px] p-7`,
  revoked: `${CARD} max-w-[420px] p-8 text-center`,
  done: `${CARD} max-w-[460px] p-8 text-center`,
  queue: "flex max-h-[85vh] w-full max-w-[560px] flex-col rounded-[26px] bg-codiq-surface p-6",
} as const;

/**
 * The till's five dialogs, one shell (review 3): Tab used to walk out of an open panel to the scan
 * box and the cart behind the overlay. Escape and where focus returns stay with the page's own
 * key handler — it knows which panel may be dismissed and puts focus back in the scan box.
 */
export function TillDialog(props: {
  label: string;
  panel: keyof typeof PANELS;
  testId?: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  useFocusTrap(box);
  return (
    <div
      ref={box}
      tabIndex={-1}
      className="fixed inset-0 z-50 grid place-items-center bg-codiq-scrim/50 p-4 outline-none"
      role="dialog"
      aria-modal="true"
      aria-label={props.label}
    >
      <div className={PANELS[props.panel]} data-testid={props.testId}>
        {props.children}
      </div>
    </div>
  );
}
