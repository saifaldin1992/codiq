/** What his plan has to tell a merchant over his dashboard: each line loads when there is one. */
import { Suspense } from "react";
import { lazyScreen } from "@/lib/lazy-page";
import type { FeaturesStopping } from "./FeaturesStoppingNotice";
import type { OrderLimit } from "./OrderLimitNotice";
import type { PlanFit } from "./PlanFitNotice";
import type { TillMonth } from "./TillMonthNotice";

export type PlanNews = {
  /** ق-504: null while his orders are far from the month's limit. */
  orderLimit?: OrderLimit | null;
  /** ق-560: null while the till has sales enough left in the month. */
  tillSales?: TillMonth | null;
  /** ق-511: null unless a smaller plan leaves some features a day to stop on. */
  featuresStopping?: FeaturesStopping[] | null;
  /** ق-559: null while his plan has room for all he has. */
  planFit?: PlanFit | null;
  /** ق-516: null while he has message codes enough. */
  messageCredit?: { left: number } | null;
};

const OrderLimitNotice = lazyScreen(() => import("./OrderLimitNotice"), "OrderLimitNotice");
const TillMonthNotice = lazyScreen(() => import("./TillMonthNotice"), "TillMonthNotice");
const FeaturesStoppingNotice = lazyScreen(
  () => import("./FeaturesStoppingNotice"),
  "FeaturesStoppingNotice"
);
const PlanFitNotice = lazyScreen(() => import("./PlanFitNotice"), "PlanFitNotice");
const LowCreditNotice = lazyScreen(
  () => import("@/components/message-credit/LowCreditNotice"),
  "LowCreditNotice"
);

export const hasPlanNews = (news: PlanNews) =>
  Boolean(
    news.orderLimit || news.tillSales || news.featuresStopping || news.planFit || news.messageCredit
  );

export function PlanNotices({ news, storeSlug }: { news: PlanNews; storeSlug: string }) {
  const { orderLimit, tillSales, featuresStopping, planFit, messageCredit } = news;
  return (
    <Suspense fallback={null}>
      {orderLimit ? <OrderLimitNotice limit={orderLimit} storeSlug={storeSlug} /> : null}
      {tillSales ? <TillMonthNotice month={tillSales} storeSlug={storeSlug} /> : null}
      {featuresStopping ? (
        <FeaturesStoppingNotice rows={featuresStopping} storeSlug={storeSlug} />
      ) : null}
      {planFit ? <PlanFitNotice fit={planFit} storeSlug={storeSlug} /> : null}
      {messageCredit ? <LowCreditNotice left={messageCredit.left} storeSlug={storeSlug} /> : null}
    </Suspense>
  );
}
