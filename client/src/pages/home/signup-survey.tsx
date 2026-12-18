/**
 * Ideas study ع-14 — three optional questions above the signup fields: the business type
 * (prefills the market profile), where the merchant sells today, and the orders a month (both
 * shown to the platform owner with the application). Every one may be skipped.
 */
import { MONTHLY_ORDER_BANDS, SALES_CHANNELS } from "@shared/merchant/signup-survey";
import { BusinessTypeOptions } from "@/components/BusinessTypeOptions";
import { t } from "@/i18n";

const CHIP =
  "flex cursor-pointer items-center gap-1.5 rounded-full border border-codiq-border px-3 py-1.5 text-xs font-semibold text-codiq-text-secondary has-[:checked]:border-codiq-accent has-[:checked]:bg-codiq-accent-soft has-[:checked]:text-codiq-accent";

/** The survey's answers as the register route reads them. */
export function surveyAnswers(form: FormData) {
  return {
    businessType: form.get("businessType") || null,
    salesChannels: form.getAll("salesChannels"),
    monthlyOrders: form.get("monthlyOrders") || null,
  };
}

export function SignupSurvey() {
  return (
    <fieldset
      data-testid="signup-survey"
      className="space-y-3 rounded-2xl border border-codiq-border bg-codiq-surface-sunken p-4 sm:col-span-2"
    >
      <legend className="px-1 text-sm font-bold text-codiq-text">{t("survey.title")}</legend>
      <p className="text-xs text-codiq-text-muted">{t("survey.hint")}</p>
      <label className="block space-y-1.5 text-sm font-semibold text-codiq-text-secondary">
        <span>{t("survey.businessType")}</span>
        <select
          name="businessType"
          data-testid="survey-business-type"
          className="w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3 py-2.5 text-sm text-codiq-text"
        >
          <BusinessTypeOptions current="" />
        </select>
      </label>
      <div className="space-y-1.5">
        <p className="text-sm font-semibold text-codiq-text-secondary">{t("survey.channels")}</p>
        <div className="flex flex-wrap gap-2">
          {SALES_CHANNELS.map((channel) => (
            <label key={channel} className={CHIP}>
              <input
                type="checkbox"
                name="salesChannels"
                value={channel}
                data-testid={`survey-channel-${channel}`}
                className="sr-only"
              />
              {t(`survey.channel.${channel}`)}
            </label>
          ))}
        </div>
      </div>
      <div className="space-y-1.5">
        <p className="text-sm font-semibold text-codiq-text-secondary">{t("survey.orders")}</p>
        <div className="flex flex-wrap gap-2">
          {MONTHLY_ORDER_BANDS.map((band) => (
            <label key={band} className={CHIP}>
              <input
                type="radio"
                name="monthlyOrders"
                value={band}
                data-testid={`survey-orders-${band}`}
                className="sr-only"
              />
              {t(`survey.orders.${band}`)}
            </label>
          ))}
        </div>
      </div>
    </fieldset>
  );
}
