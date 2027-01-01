/**
 * ق-517 — «رصيد رسائل التجار»: the owner adds codes to a merchant once his money has come, reads
 * who is running out, and writes the prices.
 */
import "@/i18n/for-message-credit"; // first: its words
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { Badge } from "@/components/ui/badge";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { usePausedWords } from "@/hooks/usePausedWords";
import { t } from "@/i18n";
import { dayTime, iqd, num } from "@/lib/locale";
import { useDashboardResource } from "@/lib/use-dashboard-resource";
import { usePaged } from "@/messaging/usePaged";
import { useState } from "react";
import { Link } from "wouter";
import { AddCredit } from "./AddCredit";
import { countedCodes } from "./codes";
import { CreditPrices } from "./CreditPrices";
import type { CreditMerchant, CreditPlan, CreditSettings, Topup } from "./owner-types";
import { Row, Section } from "./parts";
import { planTitle } from "@shared/plans/plan-name";

type List<T> = ReturnType<typeof usePaged<T>>;

/** A list's rows, with what stands for them while they are read, refused or none. */
function Lines<T>(props: { list: List<T>; none: string; children: (row: T) => React.ReactNode }) {
  const { rows, failure, nextCursor, busy, more, reload } = props.list;
  return (
    <>
      {failure ? <NotRead why={failure} onRetry={() => void reload()} /> : null}
      {rows || failure ? null : <LoadingLine />}
      {rows?.length === 0 ? (
        <p className="text-sm text-codiq-text-muted">{props.none}</p>
      ) : (
        <ul>{rows?.map(props.children)}</ul>
      )}
      <LoadMoreButton cursor={nextCursor} busy={busy} onLoad={more} />
    </>
  );
}

const planOf = ({ isTrial, planName }: CreditMerchant) => {
  if (isTrial) return t("credit.merchants.trial");
  return planName
    ? t("credit.merchants.plan", { plan: planTitle(planName) })
    : t("credit.merchants.noPlan");
};

function Merchants({ list }: { list: List<CreditMerchant> }) {
  return (
    <Section title={t("credit.merchants")} testId="credit-merchants">
      <Lines list={list} none={t("credit.merchants.none")}>
        {(merchant) => (
          <Row
            key={merchant.id}
            testId={`credit-merchant-${merchant.id}`}
            name={merchant.name}
            hint={planOf(merchant)}
          >
            {merchant.left > 0 ? (
              countedCodes(merchant.left)
            ) : (
              <Badge tone="warning">{t("credit.merchants.spent")}</Badge>
            )}
          </Row>
        )}
      </Lines>
    </Section>
  );
}

function Monthly({ trialCodes }: { trialCodes: number }) {
  const { data, failure, reload } = useDashboardResource<{ plans: CreditPlan[] }>(
    "/api/platform/plans",
    t("credit.notRead")
  );
  const sold = data?.plans.filter((plan) => plan.isActive);
  return (
    <Section title={t("credit.month")} testId="credit-month">
      <ul>
        <Row name={t("credit.month.trial")}>{num(trialCodes)}</Row>
        {sold?.map((plan) => (
          <Row key={plan.code} name={plan.name}>
            {num(plan.monthlyCodes)}
          </Row>
        ))}
      </ul>
      {failure ? <NotRead why={failure} onRetry={reload} /> : null}
      <Link
        href="/platform/dashboard/plans"
        className="text-sm font-bold text-codiq-accent underline"
      >
        {t("credit.month.change")}
      </Link>
    </Section>
  );
}

function Recent({ list }: { list: List<Topup> }) {
  return (
    <Section title={t("credit.recent")} testId="credit-recent">
      <Lines list={list} none={t("credit.recent.none")}>
        {(one) => (
          <Row
            key={one.id}
            testId="credit-recent-row"
            name={t("credit.recent.line", {
              count: countedCodes(one.units),
              name: one.merchantName,
            })}
            hint={t("credit.recent.by", {
              ...{ price: iqd(one.amountIqd), by: one.recordedByLabel },
              time: dayTime(one.createdAt),
            })}
          />
        )}
      </Lines>
    </Section>
  );
}

export function OwnerCredit() {
  const { data, failure, reload } = useDashboardResource<{ settings: CreditSettings }>(
    "/api/platform/message-credit",
    t("credit.notRead")
  );
  const [typed, setTyped] = useState("");
  const query = new URLSearchParams({ limit: "20", q: usePausedWords(typed) });
  const merchants = usePaged<CreditMerchant>(
    `/api/platform/message-credit/merchants?${query}`,
    "merchants"
  );
  const topups = usePaged<Topup>("/api/platform/message-credit/topups?limit=10", "topups");
  if (failure) return <NotRead why={failure} onRetry={reload} />;
  if (!data) return <LoadingLine />;
  const reread = () => {
    reload();
    void merchants.reload();
    void topups.reload();
  };
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2" data-testid="owner-message-credit">
      <div className="space-y-4">
        <AddCredit
          words={typed}
          onWords={setTyped}
          merchants={merchants.rows ?? []}
          packPriceIqd={data.settings.packPriceIqd}
          onChange={reread}
        />
        <Merchants list={merchants} />
      </div>
      <div className="space-y-4">
        <CreditPrices saved={data.settings} onSaved={reread} />
        <Monthly trialCodes={data.settings.trialCodes} />
        <Recent list={topups} />
      </div>
    </div>
  );
}
