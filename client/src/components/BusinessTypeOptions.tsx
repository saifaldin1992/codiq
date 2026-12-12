/**
 * ل-7: the business-type choices. A value typed before the list existed stays
 * selectable as it is, so opening the profile never silently changes it.
 */
import { BUSINESS_TYPES } from "@shared/market/business-types";
import { t } from "@/i18n";

export function BusinessTypeOptions({
  current,
  emptyLabel = t("businessType.choose"),
}: {
  current: string;
  emptyLabel?: string;
}) {
  const legacy = current && !(BUSINESS_TYPES as readonly string[]).includes(current);
  return (
    <>
      <option value="">{emptyLabel}</option>
      {legacy ? <option value={current}>{current}</option> : null}
      {BUSINESS_TYPES.map((type) => (
        <option key={type} value={type}>
          {type}
        </option>
      ))}
    </>
  );
}
