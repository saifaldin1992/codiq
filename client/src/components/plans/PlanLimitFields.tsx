/**
 * A plan's counted limits in the owner's editor, for a plan he changes and one he makes. A count
 * that may have none is «بلا حد» by its own box (ق-558), so nobody types a number that means it.
 */
import { Input } from "@/components/ui/input";
import { t } from "@/i18n";
import { MAY_BE_UNLIMITED, UNLIMITED } from "@shared/plans/limits";
import { LIMIT_LABELS } from "./plan-terms";

type Limits = Record<string, string>;
const NONE = String(UNLIMITED);

function LimitField(props: {
  name: string;
  value: string;
  onChange: (value: string) => void;
  testId: string;
  mayBeUnlimited: boolean;
}) {
  const none = props.value === NONE;
  return (
    <div className="space-y-1 text-[11px] font-semibold text-codiq-text-secondary">
      <label className="block space-y-1">
        <span>{props.name}</span>
        <Input
          data-testid={props.testId}
          value={none ? "" : props.value}
          placeholder={none ? t("planTerms.unlimited") : undefined}
          disabled={none}
          onChange={(event) => props.onChange(event.target.value)}
          inputMode="numeric"
          dir={none ? "rtl" : "ltr"}
          className="h-8 text-sm"
        />
      </label>
      {props.mayBeUnlimited ? (
        <label className="flex items-center gap-1.5">
          <input
            type="checkbox"
            data-testid={`${props.testId}-unlimited`}
            aria-label={`${props.name}: ${t("planTerms.unlimited")}`}
            checked={none}
            onChange={(event) => props.onChange(event.target.checked ? NONE : "")}
          />
          {t("planTerms.unlimited")}
        </label>
      ) : null}
    </div>
  );
}

export function PlanLimitFields(props: {
  limits: Limits;
  onChange: (limits: Limits) => void;
  testPrefix: string;
  className?: string;
}) {
  return (
    <div className={props.className ?? "grid grid-cols-2 gap-2"}>
      {Object.entries(LIMIT_LABELS).map(([key, label]) => (
        <LimitField
          key={key}
          name={label()}
          value={props.limits[key] ?? "0"}
          onChange={(value) => props.onChange({ ...props.limits, [key]: value })}
          testId={`${props.testPrefix}-${key}`}
          mayBeUnlimited={MAY_BE_UNLIMITED.includes(key)}
        />
      ))}
    </div>
  );
}

/** Is it among the prices, or made for one merchant? */
export function PlanListedField(props: {
  listed: boolean;
  onChange: (listed: boolean) => void;
  testId: string;
}) {
  return (
    <div className="mt-3 space-y-1">
      <label className="flex items-center gap-2 text-xs font-semibold text-codiq-text">
        <input
          type="checkbox"
          data-testid={props.testId}
          checked={props.listed}
          onChange={(event) => props.onChange(event.target.checked)}
        />
        {t("planTerms.listed")}
      </label>
      <p className="text-[11px] leading-5 text-codiq-text-secondary">{t("planTerms.listedHint")}</p>
    </div>
  );
}
