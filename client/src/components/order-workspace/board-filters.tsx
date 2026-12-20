/**
 * Ideas study ع-2 — the orders list's finer filters (governorate, payment method and status,
 * channel, courier, product and variant) and the numbers on its status tabs. The server applies
 * the same filters to the list, the CSV export and the counts (services/orders/list-filters.ts),
 * so a tab's number is the number of rows it opens.
 */
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { dashboardApi } from "@/lib/dashboard-api";
import { GOVERNORATES } from "@shared/geo/governorates";
import { numberFormat } from "@/lib/locale";
import { EMPTY_BOARD, type BoardFilters } from "@/lib/order-board";
import { PAYMENT_METHOD_LABEL, type Order } from "./shared";
import { ProductFilter } from "./product-filter";

const PAYMENT_METHODS = Object.keys(PAYMENT_METHOD_LABEL).filter((code) => code !== "legacy");
const PAYMENT_STATUSES = [
  "unpaid",
  "awaiting_transfer",
  "awaiting_payment",
  "instalments",
  "paid",
  "partially_paid",
  "refunded",
] as const;
const CHANNELS = ["store", "market", "pos"] as const;

type Stage = { code: string; label: string; enabled: boolean };
type Board = {
  counts: Record<string, number>;
  total: number;
  couriers: string[];
  deliveryStages: Stage[];
};

/**
 * The tab counts under the filters on screen (the status aside). `query` is the list's own
 * query without status, limit or cursor; `null` (the platform view) asks nothing.
 */
export function useStatusCounts(storeSlug: string | null, query: string, refresh: unknown) {
  const [board, setBoard] = useState<Board | null>(null);
  useEffect(() => {
    if (!storeSlug) return;
    let live = true;
    const store = encodeURIComponent(storeSlug);
    dashboardApi<Board>(`/api/merchant/stores/${store}/order-status-counts?${query}`)
      .then((answer) => live && setBoard(answer))
      .catch(() => live && setBoard(null));
    return () => {
      live = false;
    };
  }, [storeSlug, query, refresh]);
  return board;
}

/** The number a status chip shows: «بحاجة لإجراء» is new + processing, «الكل» the total. */
export function chipCount(board: Board | null, value: string, actionNeeded: readonly string[]) {
  if (!board) return null;
  const count =
    value === "action-needed"
      ? actionNeeded.reduce((sum, status) => sum + (board.counts[status] ?? 0), 0)
      : value === ""
        ? board.total
        : (board.counts[value] ?? 0);
  return numberFormat.format(count);
}

type Option = { value: string; label: string };

const SELECT =
  "w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3 py-2 text-sm " +
  "text-codiq-text outline-none focus:border-codiq-accent";

function Choice({
  name,
  label,
  value,
  options,
  onChange,
}: {
  name: keyof BoardFilters;
  label: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px] font-bold text-codiq-text-muted">{label}</span>
      <select
        data-testid={`orders-board-${name}`}
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={SELECT}
      >
        <option value="">{t("orders.board.any")}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The fixed choices, in the order they show. */
const FIXED: Array<{
  name: "governorate" | "paymentMethod" | "paymentStatus" | "channel";
  label: () => string;
  options: () => Option[];
}> = [
  {
    name: "governorate",
    label: () => t("orders.board.governorate"),
    options: () => GOVERNORATES.map((entry) => ({ value: entry.key, label: entry.ar })),
  },
  {
    name: "paymentMethod",
    label: () => t("orders.board.paymentMethod"),
    options: () =>
      PAYMENT_METHODS.map((code) => ({ value: code, label: PAYMENT_METHOD_LABEL[code] ?? code })),
  },
  {
    name: "paymentStatus",
    label: () => t("orders.board.paymentStatus"),
    options: () =>
      PAYMENT_STATUSES.map((code) => ({
        value: code,
        label: t(`orders.board.paymentStatus.${code}`),
      })),
  },
  {
    name: "channel",
    label: () => t("orders.board.channel"),
    options: () =>
      CHANNELS.map((code) => ({ value: code, label: t(`orders.board.channel.${code}`) })),
  },
];

/** The couriers the store used — plus the chosen one, should it have left that list. */
function courierOptions(couriers: string[], chosen: string): Option[] {
  const names = !chosen || couriers.includes(chosen) ? couriers : [chosen, ...couriers];
  return names.map((name) => ({ value: name, label: name }));
}

/** The stages the store uses — plus the chosen one, should the merchant have hidden it since. */
function stageOptions(stages: Stage[], chosen: string): Option[] {
  return stages
    .filter((stage) => stage.enabled || stage.code === chosen)
    .map((stage) => ({ value: stage.code, label: stage.label }));
}

/** ع-1: the delivery stage beside a row's status, while the parcel is being prepared or is out. */
export function StageBadge({ board, order }: { board: Board | null; order: Order }) {
  const live = order.status === "preparation" || order.status === "out_for_delivery";
  const stage = live ? board?.deliveryStages.find((row) => row.code === order.deliveryStage) : null;
  if (!stage) return null;
  return (
    <span
      data-testid={`order-stage-${order.orderNumber}`}
      className="inline-flex rounded-full border border-codiq-border-strong px-2 py-0.5 text-[11px] font-bold text-codiq-text-secondary"
    >
      {stage.label}
    </span>
  );
}

export function BoardFilterBar({
  storeSlug,
  value,
  board,
  onChange,
}: {
  storeSlug: string;
  value: BoardFilters;
  board: Board | null;
  onChange: (next: BoardFilters) => void;
}) {
  const couriers = board?.couriers ?? [];
  const set = (name: keyof BoardFilters) => (next: string) => onChange({ ...value, [name]: next });
  return (
    <div data-testid="orders-board-filters" className="mt-4 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold text-codiq-text-secondary">{t("orders.board.title")}</p>
        {Object.values(value).some(Boolean) ? (
          <button
            type="button"
            data-testid="orders-board-reset"
            onClick={() => onChange(EMPTY_BOARD)}
            className="text-xs font-bold text-codiq-accent hover:underline"
          >
            {t("orders.board.reset")}
          </button>
        ) : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {FIXED.map((field) => (
          <Choice
            key={field.name}
            name={field.name}
            label={field.label()}
            value={value[field.name]}
            options={field.options()}
            onChange={set(field.name)}
          />
        ))}
        <Choice
          name="stage"
          label={t("orders.board.stage")}
          value={value.stage}
          options={stageOptions(board?.deliveryStages ?? [], value.stage)}
          onChange={set("stage")}
        />
        {couriers.length || value.courier ? (
          <Choice
            name="courier"
            label={t("orders.board.courier")}
            value={value.courier}
            options={courierOptions(couriers, value.courier)}
            onChange={set("courier")}
          />
        ) : null}
        <ProductFilter
          storeSlug={storeSlug}
          productId={value.productId}
          variantId={value.variantId}
          onChange={(productId, variantId) => onChange({ ...value, productId, variantId })}
        />
      </div>
    </div>
  );
}
