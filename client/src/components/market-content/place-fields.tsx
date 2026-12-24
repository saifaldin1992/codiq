import { TextField } from "@/components/ui/field";
import { t } from "@/i18n";

/** ق-498: where it stands among the others, and whether shoppers see it. */
export function PlaceFields(props: {
  sortOrder: string;
  isActive: boolean;
  onChange: (change: { sortOrder?: string; isActive?: boolean }) => void;
  testPrefix: string;
}) {
  return (
    <>
      <label className="space-y-1 text-xs">
        <span>{t("marketContent.order")}</span>
        <TextField
          type="number"
          min={0}
          max={1000}
          value={props.sortOrder}
          onChange={(event) => props.onChange({ sortOrder: event.target.value })}
          data-testid={`${props.testPrefix}-order`}
        />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={props.isActive}
          onChange={(event) => props.onChange({ isActive: event.target.checked })}
          data-testid={`${props.testPrefix}-shown`}
        />{" "}
        {t("marketContent.shown")}
      </label>
    </>
  );
}
