/**
 * و-2 (ق-366) — one internal customer number in full, for the owner: its phone, its delivery
 * record across the platform (the card the top-plan merchant sees), every store it appeared in
 * with the name it gave there, its market account, and which stores looked it up.
 */
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";
import { dayFormat, dateTimeFormat, numberFormat } from "@/lib/locale";
import { customerIdentity, type CustomerIdentityDetail } from "@/lib/platform-customers";
import { ReliabilityCard } from "@/components/reliability/ReliabilityCard";

const day = (value: string | null) =>
  value ? dayFormat.format(new Date(value)) : t("platformCustomers.none");
const HEADING = "text-sm font-bold text-codiq-text";

function StoresTable({ stores }: { stores: CustomerIdentityDetail["stores"] }) {
  const heads: MessageKey[] = [
    "platformCustomers.detail.store",
    "platformCustomers.detail.name",
    "platformCustomers.detail.kind",
    "platformCustomers.col.orders",
    "platformCustomers.detail.since",
    "platformCustomers.col.lastOrder",
  ];
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-start text-sm" data-testid="identity-stores">
        <thead>
          <tr className="border-b border-codiq-border text-xs text-codiq-text-muted">
            {heads.map((head) => (
              <th key={head} className="px-2 py-2 text-start font-bold">
                {t(head)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {stores.map((row) => (
            <tr
              key={row.storeSlug}
              data-testid="identity-store"
              className="border-b border-codiq-border"
            >
              <td className="px-2 py-2 font-bold">{row.storeName}</td>
              <td className="px-2 py-2">{row.name}</td>
              <td className="px-2 py-2 text-xs">
                {t(
                  row.guest
                    ? "platformCustomers.detail.guest"
                    : "platformCustomers.detail.registered"
                )}
                {row.phoneVerified ? ` · ${t("platformCustomers.detail.verified")}` : ""}
              </td>
              <td className="px-2 py-2">{numberFormat.format(row.orders)}</td>
              <td className="px-2 py-2">{day(row.since)}</td>
              <td className="px-2 py-2">{day(row.lastOrderAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Lookups({ lookups }: { lookups: CustomerIdentityDetail["lookups"] }) {
  return (
    <div className="space-y-2">
      <h3 className={HEADING}>
        {t("platformCustomers.detail.lookups", { count: numberFormat.format(lookups.total) })}
      </h3>
      {lookups.recent.length ? (
        <ul className="space-y-1 text-sm" data-testid="identity-lookups">
          {lookups.recent.map((row) => (
            <li key={`${row.storeSlug}-${row.at}`} className="text-codiq-text-secondary">
              <span className="font-bold text-codiq-text">{row.storeName}</span>
              {" · "}
              {t(`platformCustomers.detail.source.${row.source}` as MessageKey)}
              {" · "}
              {dateTimeFormat.format(new Date(row.at))}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-codiq-text-muted">
          {t("platformCustomers.detail.lookupsNone")}
        </p>
      )}
    </div>
  );
}

function IdentityHeader({ detail }: { detail: CustomerIdentityDetail }) {
  return (
    <div className="space-y-1">
      <h2 className="text-lg font-bold text-codiq-text">
        {t("platformCustomers.detail.title")}{" "}
        <span dir="ltr" data-testid="identity-phone">
          {detail.phone}
        </span>
      </h2>
      <p className="font-mono text-xs text-codiq-text-muted" dir="ltr">
        {detail.internalId}
      </p>
      <p className="text-xs text-codiq-text-muted">
        {t("platformCustomers.detail.firstSeen", { date: day(detail.firstSeenAt) })}
      </p>
    </div>
  );
}

function MarketAccount({ account }: { account: CustomerIdentityDetail["marketAccount"] }) {
  return (
    <div className="space-y-1">
      <h3 className={HEADING}>{t("platformCustomers.detail.market")}</h3>
      <p className="text-sm text-codiq-text-secondary" data-testid="identity-market">
        {account
          ? t("platformCustomers.detail.marketSince", {
              name: account.name ?? t("platformCustomers.none"),
              date: day(account.since),
            })
          : t("platformCustomers.detail.marketNone")}
      </p>
    </div>
  );
}

export function CustomerIdentityView({
  internalId,
  onBack,
}: {
  internalId: string;
  onBack: () => void;
}) {
  const [detail, setDetail] = useState<CustomerIdentityDetail | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    customerIdentity(internalId)
      .then((answer) => live && setDetail(answer))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [internalId]);
  return (
    <section
      data-testid="customer-identity"
      className="space-y-5 rounded-3xl border border-codiq-border bg-codiq-surface p-5"
    >
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1 text-sm font-bold text-codiq-accent"
      >
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
        {t("platformCustomers.back")}
      </button>
      {failed ? (
        <p role="alert" className="text-sm text-codiq-danger">
          {t("platformCustomers.detail.failed")}
        </p>
      ) : null}
      {detail ? (
        <>
          <IdentityHeader detail={detail} />
          <div className="space-y-2">
            <h3 className={HEADING}>{t("platformCustomers.detail.record")}</h3>
            <ReliabilityCard record={detail.reliability} />
          </div>
          <div className="space-y-2">
            <h3 className={HEADING}>
              {t("platformCustomers.detail.stores", {
                count: numberFormat.format(detail.stores.length),
              })}
            </h3>
            <StoresTable stores={detail.stores} />
          </div>
          <MarketAccount account={detail.marketAccount} />
          <Lookups lookups={detail.lookups} />
        </>
      ) : null}
    </section>
  );
}
