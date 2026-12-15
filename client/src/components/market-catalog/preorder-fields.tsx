import { t } from "@/i18n";

type PreorderDraft = {
  preorderReleaseOn: string | null;
  preorderShipsBy: string | null;
  preorderCap: number | null;
};

/**
 * The pre-order part of the market editor: the two dates, and ideas study س-5's cap — how many
 * units open orders may hold before booking closes (empty: no cap).
 */
export function PreorderFields({
  draft,
  set,
  input,
}: {
  draft: PreorderDraft;
  set: (patch: Partial<PreorderDraft>) => void;
  input: string;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="space-y-1 text-xs">
        <span>{t("preorder.releaseOn")}</span>
        <input
          type="date"
          value={draft.preorderReleaseOn ?? ""}
          onChange={(event) => set({ preorderReleaseOn: event.target.value || null })}
          className={input}
        />
      </label>
      <label className="space-y-1 text-xs">
        <span>{t("preorder.shipsBy")}</span>
        <input
          type="date"
          value={draft.preorderShipsBy ?? ""}
          onChange={(event) => set({ preorderShipsBy: event.target.value || null })}
          className={input}
        />
      </label>
      <label className="space-y-1 text-xs sm:col-span-2">
        <span>{t("preorder.cap")}</span>
        <input
          inputMode="numeric"
          value={draft.preorderCap?.toString() ?? ""}
          onChange={(event) => {
            const digits = event.target.value.replace(/[^\d]/g, "");
            set({ preorderCap: digits ? Number(digits) : null });
          }}
          className={input}
          data-testid="market-editor-preorder-cap"
        />
        <span className="text-codiq-text-muted">{t("preorder.capHint")}</span>
      </label>
    </div>
  );
}
