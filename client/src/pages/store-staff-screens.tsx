import type { ReactNode } from "react";
import { ActivityLog } from "@/components/ActivityLog";
import { CustomersDirectory } from "@/components/CustomersDirectory";
import { NotificationCenter } from "@/components/NotificationCenter";
import { ProductCatalogManager } from "@/components/ProductCatalogManager";
import { StoreMessagesWorkspace } from "@/components/StoreMessagesWorkspace";
import { StoreTeamManager } from "@/components/StoreTeamManager";
import { TeamMessages } from "@/components/TeamMessages";
import { TrashBin } from "@/components/TrashBin";
import { MerchantFinancePanel } from "@/components/MerchantFinancePanel";
import type { StorePermissionCode } from "@/config/navigation";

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
  inventory: {
    permission: "inventory.update",
    render: (slug) => <ProductCatalogManager storeSlug={slug} mode="inventory" />,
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
