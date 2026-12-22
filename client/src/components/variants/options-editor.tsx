/**
 * The merchant's variant options as key/value rows (Phase 20A-2): «اللون: أحمر»,
 * «المقاس: L». Blank keys are dropped when the form saves.
 */
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { TextField } from "@/components/ui/field";

export type OptionRow = { key: string; value: string };

export function VariantOptionsEditor({
  rows,
  onChange,
}: {
  rows: OptionRow[];
  onChange: (rows: OptionRow[]) => void;
}) {
  const setAt = (index: number, patch: Partial<OptionRow>) =>
    onChange(rows.map((entry, at) => (at === index ? { ...entry, ...patch } : entry)));
  return (
    <div className="space-y-2 sm:col-span-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-codiq-text-secondary">{t("variants.options")}</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onChange([...rows, { key: "", value: "" }])}
        >
          <Plus className="ml-1 h-3.5 w-3.5" />
          {t("variants.addOption")}
        </Button>
      </div>
      {rows.map((row, index) => (
        <div key={index} className="grid grid-cols-[1fr_1fr_auto] gap-2">
          <TextField
            aria-label={t("variants.optionKey", { n: index + 1 })}
            placeholder={t("variants.optionKeyHint")}
            value={row.key}
            onChange={(event) => setAt(index, { key: event.target.value })}
          />
          <TextField
            aria-label={t("variants.optionValue", { n: index + 1 })}
            placeholder={t("variants.optionValueHint")}
            value={row.value}
            onChange={(event) => setAt(index, { value: event.target.value })}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t("variants.removeOption", { n: index + 1 })}
            className="self-center text-codiq-danger-hover"
            onClick={() => onChange(rows.filter((_, at) => at !== index))}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      ))}
    </div>
  );
}
