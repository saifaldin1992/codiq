/**
 * One customer in the store's directory — moved out of CustomersDirectory for ل-10, where the
 * merchant chooses which of its optional parts show (the name always does).
 */
import { UserRound } from "lucide-react";
import { CustomerAccess } from "@/components/customers/access-control";
import { ActivityBadge, type Activity } from "@/components/customers/activity";
import { PurchaseChips } from "@/components/customers/purchase-chips";
import { RowGroups } from "@/components/customers/row-groups";
import type { CustomerGroup, GroupTag } from "@/lib/customer-groups";
import type { ListPrefs } from "@/lib/list-prefs";
import { dayFormat, num } from "@/lib/locale";
import { t } from "@/i18n";
import { useMay } from "@/lib/may";
import { BirthdayChip } from "@/components/customers/birthday-chip";
import { IconTile } from "@/components/ui/icon-tile";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export type CustomerRow = {
  id: string;
  fullName: string;
  isGuest?: boolean;
  phone: string | null;
  email: string | null;
  createdAt: string;
  /** ق-316: the birthday he gave, `YYYY-MM-DD`; null when none. */
  birthDate?: string | null;
  ordersCount: number;
  isActive: boolean;
  groups: GroupTag[];
  activity?: Activity;
  /** ع-10: the first purchase and the average purchase; null without one. */
  firstOrderAt?: string | null;
  averageOrderIqd?: number | null;
};

export const CUSTOMER_COLUMNS = [
  "contact",
  "groups",
  "activity",
  "orders",
  "purchases",
  "joined",
] as const;
export type CustomerColumn = (typeof CUSTOMER_COLUMNS)[number];

export function CustomerRowCard({
  storeSlug,
  customer,
  groups,
  view,
  patch,
  onGroupsChanged,
  onError,
}: {
  storeSlug: string;
  customer: CustomerRow;
  groups: CustomerGroup[];
  view: ListPrefs<CustomerColumn>;
  patch: (change: Partial<CustomerRow>) => void;
  onGroupsChanged: () => void;
  onError: (message: string) => void;
}) {
  return (
    <Card
      look="sm"
      data-testid="customer-row"
      className="flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex min-w-0 items-center gap-3">
        <IconTile icon={UserRound} size="sm" />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-codiq-text">
            {customer.fullName}
            {customer.isActive ? null : (
              <Badge data-testid="customer-blocked" tone="danger" size="sm" className="mr-2">
                {t("list.customer.blocked")}
              </Badge>
            )}
          </p>
          {view.shows("contact") ? (
            <p
              data-testid="customer-row-contact"
              className="mt-0.5 truncate text-xs text-codiq-text-muted"
              dir="ltr"
            >
              {[customer.phone, customer.email].filter(Boolean).join(" · ") || "—"}
            </p>
          ) : null}
          {view.shows("groups") ? (
            <RowGroups
              storeSlug={storeSlug}
              customerId={customer.id}
              tags={customer.groups ?? []}
              groups={groups}
              onChanged={(tags) => {
                patch({ groups: tags });
                onGroupsChanged();
              }}
              onError={onError}
            />
          ) : null}
        </div>
      </div>
      <CustomerChips
        storeSlug={storeSlug}
        customer={customer}
        view={view}
        patch={patch}
        onError={onError}
      />
    </Card>
  );
}

function CustomerChips({
  storeSlug,
  customer,
  view,
  patch,
  onError,
}: {
  storeSlug: string;
  customer: CustomerRow;
  view: ListPrefs<CustomerColumn>;
  patch: (change: Partial<CustomerRow>) => void;
  onError: (message: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
      {view.shows("activity") ? <ActivityBadge activity={customer.activity} /> : null}
      {view.shows("orders") ? (
        <Badge tone="neutral">
          {t("list.customer.orders", { count: num(customer.ordersCount) })}
        </Badge>
      ) : null}
      {view.shows("purchases") ? <PurchaseChips {...customer} /> : null}
      {customer.birthDate ? <BirthdayChip birthDate={customer.birthDate} /> : null}
      {view.shows("joined") ? (
        <Badge tone="neutral">
          {t("list.customer.joined", {
            date: dayFormat.format(new Date(customer.createdAt)),
          })}
        </Badge>
      ) : null}
      {useMay()("settings.manage") ? (
        <CustomerAccess
          storeSlug={storeSlug}
          customer={customer}
          onChanged={(isActive) => patch({ isActive })}
          onError={onError}
        />
      ) : null}
    </div>
  );
}
