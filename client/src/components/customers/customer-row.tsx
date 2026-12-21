/**
 * One customer in the store's directory — moved out of CustomersDirectory for ل-10, where the
 * merchant chooses which of its optional parts show (the name and the access control always do).
 */
import { UserRound } from "lucide-react";
import { CustomerAccess } from "@/components/customers/access-control";
import { ActivityBadge, type Activity } from "@/components/customers/activity";
import { PurchaseChips } from "@/components/customers/purchase-chips";
import { RowGroups } from "@/components/customers/row-groups";
import type { CustomerGroup, GroupTag } from "@/lib/customer-groups";
import type { ListPrefs } from "@/lib/list-prefs";
import { dayFormat } from "@/lib/locale";
import { t } from "@/i18n";
import { BirthdayChip } from "@/components/customers/birthday-chip";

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
    <div
      data-testid="customer-row"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-codiq-border bg-codiq-surface px-4 py-3 shadow-sm"
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-codiq-accent-soft text-codiq-accent-on-soft">
          <UserRound className="h-4.5 w-4.5" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-codiq-text">
            {customer.fullName}
            {customer.isActive ? null : (
              <span
                data-testid="customer-blocked"
                className="mr-2 rounded-full bg-codiq-danger-soft px-2 py-0.5 text-[10px] font-bold text-codiq-danger"
              >
                {t("list.customer.blocked")}
              </span>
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
    </div>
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
  const chip = "rounded-full bg-codiq-neutral-soft px-2.5 py-1 text-codiq-text-muted";
  return (
    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
      {view.shows("activity") ? <ActivityBadge activity={customer.activity} /> : null}
      {view.shows("orders") ? (
        <span className={chip}>{t("list.customer.orders", { count: customer.ordersCount })}</span>
      ) : null}
      {view.shows("purchases") ? <PurchaseChips {...customer} /> : null}
      {customer.birthDate ? <BirthdayChip birthDate={customer.birthDate} /> : null}
      {view.shows("joined") ? (
        <span className={chip}>
          {t("list.customer.joined", {
            date: dayFormat.format(new Date(customer.createdAt)),
          })}
        </span>
      ) : null}
      <CustomerAccess
        storeSlug={storeSlug}
        customer={customer}
        onChanged={(isActive) => patch({ isActive })}
        onError={onError}
      />
    </div>
  );
}
