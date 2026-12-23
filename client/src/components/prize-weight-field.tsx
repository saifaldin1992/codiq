/** A prize's weight in the wheel's table, saved when its box is left. */
import { TextField } from "@/components/ui/field";
import { t } from "@/i18n";
import { wholeNumber } from "@/lib/whole-number";

export function PrizeWeightField(props: {
  prize: { label: string; weight: number };
  onSave: (weight: number) => void;
}) {
  const { label, weight } = props.prize;
  return (
    <TextField
      aria-label={t("fieldName.prizeWeight", { name: label })}
      type="number"
      min={0}
      defaultValue={weight}
      onBlur={(event) => {
        const typed = wholeNumber(event.target.value);
        // Emptied is not zero: the saved weight comes back.
        if (typed === null) event.target.value = String(weight);
        else if (typed !== weight) props.onSave(typed);
      }}
      fieldSize="sm"
      className="w-20"
    />
  );
}
