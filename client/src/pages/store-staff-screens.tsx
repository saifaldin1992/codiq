import type { ReactNode } from "react";
import type { StorePermissionCode } from "@/config/store-permission-codes";
import { lazyScreen } from "@/lib/lazy-page";

const ActivityLog = lazyScreen(() => import("@/components/ActivityLog"), "ActivityLog");
const CustomersDirectory = lazyScreen(
  () => import("@/components/CustomersDirectory"),
  "CustomersDirectory"
);
const NotificationCenter = lazyScreen(
  () => import("@/components/NotificationCenter"),
  "NotificationCenter"
);
const ProductCatalogManager = lazyScreen(
  () => import("@/components/ProductCatalogManager"),
  "ProductCatalogManager"
);
const InventorySection = lazyScreen(
  () => import("@/components/catalog/inventory"),
  "InventorySection"
);
const StockCount = lazyScreen(() => import("@/components/stock-count/StockCount"), "StockCount");
const PriceTable = lazyScreen(() => import("@/components/price-table/PriceTable"), "PriceTable");
const StoreMessagesWorkspace = lazyScreen(
  () => import("@/components/StoreMessagesWorkspace"),
  "StoreMessagesWorkspace"
);
const StoreTeamManager = lazyScreen(
  () => import("@/components/StoreTeamManager"),
  "StoreTeamManager"
);
const TeamMessages = lazyScreen(() => import("@/components/TeamMessages"), "TeamMessages");
const TrashBin = lazyScreen(() => import("@/components/TrashBin"), "TrashBin");
const MerchantFinancePanel = lazyScreen(
  () => import("@/components/MerchantFinancePanel"),
  "MerchantFinancePanel"
);

type StaffScreen = {
  /** What opens it (null: every member). Presentation only — the server enforces it either way. */
  permission: StorePermissionCode | null;
  render: (storeSlug: string, permissions: string[]) => ReactNode;
};

/** The store-staff shell's screens by section — one line each instead of a branch each. */
export const STORE_STAFF_SCREENS: Record<string, StaffScreen> = {
  products: {
    permission: "catalog.products.view",
    render: (slug) => <ProductCatalogManager storeSlug={slug} mode="list" />,
  },
  "price-table": {
    permission: "catalog.products.view",
    render: (slug) => <PriceTable storeSlug={slug} />,
  },
  inventory: {
    permission: "inventory.update",
    render: (slug) => (
      <InventorySection
        storeSlug={slug}
        countPath={`/staff/stores/${slug}/dashboard/stock-count`}
      />
    ),
  },
  "stock-count": {
    permission: "inventory.update",
    render: (slug) => <StockCount storeSlug={slug} />,
  },
  // Menus pass A: the merchant's directory.
  customers: {
    permission: "customers.view",
    render: (slug) => <CustomersDirectory storeSlug={slug} />,
  },
  "team-messages": {
    permission: null,
    render: (slug) => <TeamMessages team="store" storeSlug={slug} />,
  },
  messages: {
    permission: "messages.reply",
    render: (slug) => <StoreMessagesWorkspace storeSlug={slug} />,
  },
  // ق-178: the merchant's bin; restore stays gated on catalog.trash.restore, server-side too.
  trash: {
    permission: "catalog.trash.view",
    render: (slug, permissions) => <TrashBin storeSlug={slug} permissions={permissions} />,
  },
  activity: {
    permission: "catalog.audit.view",
    render: (slug) => <ActivityLog storeSlug={slug} />,
  },
  team: { permission: "team.manage", render: (slug) => <StoreTeamManager storeSlug={slug} /> },
  // Phase 32: the merchant's accountant; the server answers 403 to anyone else.
  finance: { permission: null, render: () => <MerchantFinancePanel /> },
  settings: {
    permission: "settings.manage",
    render: (slug) => <NotificationCenter storeSlug={slug} />,
  },
};
