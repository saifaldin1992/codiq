import { DateField } from "@/components/ui/date-field";
import { TextField } from "@/components/ui/field";
import { t } from "@/i18n";

type PreorderDraft = {
  preorderReleaseOn: string | null;
  preorderShipsBy: string | null;
  preorderCap: number | null;
};

/**
 * The pre-order part of the market editor: the two dates, and ideas study س-5's cap — how many
 * units open orders may hold before booking closes. A pre-order is not saved without it (ق-541).
 */
export function PreorderFields({
  draft,
  set,
}: {
  draft: PreorderDraft;
  set: (patch: Partial<PreorderDraft>) => void;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="space-y-1 text-xs">
        <span>{t("preorder.releaseOn")}</span>
        <DateField
          type="date"
          value={draft.preorderReleaseOn ?? ""}
          onChange={(event) => set({ preorderReleaseOn: event.target.value || null })}
        />
      </label>
      <label className="space-y-1 text-xs">
        <span>{t("preorder.shipsBy")}</span>
        <DateField
          type="date"
          value={draft.preorderShipsBy ?? ""}
          onChange={(event) => set({ preorderShipsBy: event.target.value || null })}
        />
      </label>
      <label className="space-y-1 text-xs sm:col-span-2">
        <span>{t("preorder.cap")}</span>
        <TextField
          inputMode="numeric"
          value={draft.preorderCap?.toString() ?? ""}
          onChange={(event) => {
            const digits = event.target.value.replace(/[^\d]/g, "");
            set({ preorderCap: digits ? Number(digits) : null });
          }}
          data-testid="market-editor-preorder-cap"
        />
        <span className="text-codiq-text-muted">{t("preorder.capHint")}</span>
      </label>
    </div>
  );
}
