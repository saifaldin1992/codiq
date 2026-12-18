/**
 * Ideas study ع-14 — what an applicant answered in the survey before signup, on the owner's
 * registration queue: the business type, where he sells today, and the orders a month.
 * Nothing when he skipped all three.
 */
import type { MonthlyOrderBand, SalesChannel } from "@shared/merchant/signup-survey";
import { t } from "@/i18n";

export type SurveyAnswers = {
  signupChannels?: string[];
  signupMonthlyOrders?: string | null;
  stores: { businessType?: string | null }[];
};

export function SurveyAnswersLine({ request, email }: { request: SurveyAnswers; email: string }) {
  const type = request.stores[0]?.businessType;
  const channels = (request.signupChannels ?? []) as SalesChannel[];
  const orders = request.signupMonthlyOrders as MonthlyOrderBand | null | undefined;
  const parts = [
    type,
    channels.map((channel) => t(`survey.channel.${channel}`)).join(t("survey.separator")),
    orders ? t("survey.ordersShort", { band: t(`survey.orders.${orders}`) }) : null,
  ].filter(Boolean);
  if (!parts.length) return null;
  return (
    <p
      data-testid={`registration-survey-${email}`}
      className="mt-0.5 truncate text-xs text-codiq-text-muted"
    >
      {parts.join(" · ")}
    </p>
  );
}
