import { Check } from "lucide-react";
import {
  MONTHLY_ORDER_BANDS,
  type MonthlyOrderBand,
  SALES_CHANNELS,
  type SalesChannel,
} from "@shared/merchant/signup-survey";
import { BusinessTypeOptions } from "@/components/BusinessTypeOptions";
import { boxLook, SelectField } from "@/components/ui/field";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";

type Answers = {
  businessType: string;
  salesChannels: SalesChannel[];
  monthlyOrders: MonthlyOrderBand | null;
};
export const NO_ANSWERS: Answers = { businessType: "", salesChannels: [], monthlyOrders: null };

const TITLE = "text-sm font-bold text-codiq-text";

/** One answer to tap: a box to tick, or one of a set, drawn as a chip. */
function Pick(props: {
  type: "checkbox" | "radio";
  name: string;
  label: string;
  testId: string;
  on: boolean;
  onPick: () => void;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold",
        boxLook,
        props.on
          ? "border-codiq-accent bg-codiq-accent-soft text-codiq-accent-on-soft"
          : "border-codiq-field-line text-codiq-text"
      )}
    >
      <input
        type={props.type}
        name={props.name}
        checked={props.on}
        onChange={props.onPick}
        data-testid={props.testId}
        className="sr-only"
      />
      {props.on ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
      {props.label}
    </label>
  );
}

/** ع-14, ق-501 — what he sells, where he sells today, and how many orders a month. */
export function Questions(props: { answers: Answers; onAnswer: (answers: Answers) => void }) {
  const { answers, onAnswer } = props;
  const { salesChannels } = answers;
  const flip = (channel: SalesChannel) =>
    salesChannels.includes(channel)
      ? salesChannels.filter((one) => one !== channel)
      : [...salesChannels, channel];
  return (
    <div className="space-y-5" data-testid="signup-survey">
      <label className="block space-y-2">
        <span className={TITLE}>{t("survey.businessType")}</span>
        <SelectField
          name="businessType"
          data-testid="survey-business-type"
          className="h-11 text-base md:text-sm"
          value={answers.businessType}
          onChange={(event) => onAnswer({ ...answers, businessType: event.target.value })}
        >
          <BusinessTypeOptions current="" />
        </SelectField>
      </label>
      <fieldset>
        <legend className={TITLE}>{t("survey.channels")}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {SALES_CHANNELS.map((channel) => (
            <Pick
              key={channel}
              type="checkbox"
              name="salesChannels"
              label={t(`survey.channel.${channel}`)}
              testId={`survey-channel-${channel}`}
              on={salesChannels.includes(channel)}
              onPick={() => onAnswer({ ...answers, salesChannels: flip(channel) })}
            />
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className={TITLE}>{t("survey.orders")}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {MONTHLY_ORDER_BANDS.map((band) => (
            <Pick
              key={band}
              type="radio"
              name="monthlyOrders"
              label={t(`survey.orders.${band}`)}
              testId={`survey-orders-${band}`}
              on={answers.monthlyOrders === band}
              onPick={() => onAnswer({ ...answers, monthlyOrders: band })}
            />
          ))}
        </div>
      </fieldset>
    </div>
  );
}
