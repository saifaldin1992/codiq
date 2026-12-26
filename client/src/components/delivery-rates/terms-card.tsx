/** ق-526 — «شروط الطلب»: the least order, and the boxes the shopper is shown. */
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { dashboardApi } from "@/lib/dashboard-api";
import { wholeNumber } from "@/lib/whole-number";

type Boxes = { askSecondPhone: boolean; askOrderNote: boolean };
type Reply = { terms: Boxes & { minOrderIqd: number | null } };
type Draft = Boxes & { minimum: string };
type Said = { tone: "success" | "danger"; text: string } | null;

const draftOf = ({ minOrderIqd, ...boxes }: Reply["terms"]): Draft => ({
  ...boxes,
  minimum: minOrderIqd ? String(minOrderIqd) : "",
});

function useTerms(storeSlug: string) {
  const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/order-terms`;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Said>(null);
  useEffect(() => {
    let live = true;
    dashboardApi<Reply>(url, undefined, t("deliveryRates.failed")).then(
      ({ terms }) => live && setDraft(draftOf(terms)),
      (error: Error) => live && setSaid({ tone: "danger", text: error.message })
    );
    return () => {
      live = false;
    };
  }, [url]);
  const set = (part: Partial<Draft>) => setDraft((now) => now && { ...now, ...part });
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    const { minimum, ...boxes } = draft;
    const minOrderIqd = minimum.trim() ? wholeNumber(minimum) : null;
    if (minimum.trim() && !minOrderIqd) return setSaid({ tone: "danger", text: t("termsSet.bad") });
    setBusy(true);
    setSaid(null);
    try {
      const init = { method: "PUT", body: JSON.stringify({ ...boxes, minOrderIqd }) };
      const { terms } = await dashboardApi<Reply>(url, init, t("deliveryRates.failed"));
      setDraft(draftOf(terms));
      setSaid({ tone: "success", text: t("termsSet.saved") });
    } catch (error) {
      setSaid({ tone: "danger", text: (error as Error).message });
    } finally {
      setBusy(false);
    }
  }
  return { draft, set, save, busy, said };
}

const BOXES = [
  ["askSecondPhone", "termsSet.second"],
  ["askOrderNote", "termsSet.note"],
] as const;

export function TermsCard({ storeSlug }: { storeSlug: string }) {
  const { draft, set, save, busy, said } = useTerms(storeSlug);
  return (
    <Card look="xl" as="section" data-testid="terms-set">
      <h2 className="text-lg font-bold text-codiq-text">{t("termsSet.title")}</h2>
      <p className="mt-1 text-sm leading-6 text-codiq-text-muted">{t("termsSet.hint")}</p>
      <Notice tone={said?.tone ?? "success"} className="mt-3" testId="terms-set-said">
        {said?.text}
      </Notice>
      {draft ? (
        <form className="mt-4 space-y-4" onSubmit={(event) => void save(event)}>
          <label className="block space-y-1.5 text-sm font-semibold text-codiq-text">
            <span className="block">{t("termsSet.minimum")}</span>
            <TextField
              data-testid="terms-set-minimum"
              inputMode="numeric"
              dir="ltr"
              className="w-32 text-left"
              value={draft.minimum}
              onChange={(event) => set({ minimum: event.target.value })}
            />
            <span className="block text-xs font-normal leading-5 text-codiq-text-muted">
              {t("termsSet.minimumHint")}
            </span>
          </label>
          <BoxChoices draft={draft} set={set} />
          <Button type="submit" disabled={busy} data-testid="terms-set-save">
            {t("termsSet.save")}
          </Button>
        </form>
      ) : null}
    </Card>
  );
}

function BoxChoices({ draft, set }: { draft: Draft; set: (part: Partial<Draft>) => void }) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold text-codiq-text">{t("termsSet.boxes")}</legend>
      {BOXES.map(([box, words]) => (
        <label key={box} className="flex items-center gap-2 text-sm text-codiq-text">
          <input
            type="checkbox"
            checked={draft[box]}
            onChange={(event) => set({ [box]: event.target.checked })}
            className="h-5 w-5 accent-codiq-accent"
            data-testid={`terms-set-${box}`}
          />
          {t(words)}
        </label>
      ))}
      <p className="text-xs leading-5 text-codiq-text-muted">{t("termsSet.boxesHint")}</p>
    </fieldset>
  );
}
