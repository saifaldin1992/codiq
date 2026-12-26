/** ق-524 — «توصيل مجاني فوق مبلغ»: the amount an order's goods reach to pay no fee. */
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { dashboardApi } from "@/lib/dashboard-api";
import { iqd } from "@/lib/locale";
import { wholeNumber } from "@/lib/whole-number";

type Reply = { fromIqd: number | null };
type Said = { tone: "success" | "danger"; text: string } | null;

function useFreeFrom(storeSlug: string) {
  const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/free-delivery`;
  const [from, setFrom] = useState<number | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Said>(null);
  useEffect(() => {
    let live = true;
    dashboardApi<Reply>(url, undefined, t("deliveryRates.failed")).then(
      (reply) => live && setFrom(reply.fromIqd),
      (error: Error) => live && setSaid({ tone: "danger", text: error.message })
    );
    return () => {
      live = false;
    };
  }, [url]);
  async function save(fromIqd: number | null) {
    setBusy(true);
    setSaid(null);
    try {
      const init = { method: "PUT", body: JSON.stringify({ fromIqd }) };
      const reply = await dashboardApi<Reply>(url, init, t("deliveryRates.failed"));
      setFrom(reply.fromIqd);
      const text = reply.fromIqd
        ? t("deliveryRates.from.on", { amount: iqd(reply.fromIqd) })
        : t("deliveryRates.from.stopped");
      setSaid({ tone: "success", text });
    } catch (error) {
      setSaid({ tone: "danger", text: (error as Error).message });
    } finally {
      setBusy(false);
    }
  }
  return { from, busy, said, setSaid, save };
}

export function FreeFromCard({ storeSlug }: { storeSlug: string }) {
  const { from, busy, said, setSaid, save } = useFreeFrom(storeSlug);
  const [draft, setDraft] = useState("");
  useEffect(() => setDraft(from ? String(from) : ""), [from]);
  function submit(event: FormEvent) {
    event.preventDefault();
    const amount = wholeNumber(draft);
    if (!amount) return setSaid({ tone: "danger", text: t("deliveryRates.from.bad") });
    void save(amount);
  }
  return (
    <Card look="xl" as="section" data-testid="free-from">
      <h2 className="mb-1 text-lg font-bold text-codiq-text">{t("deliveryRates.from.title")}</h2>
      <p className="mb-4 text-sm leading-6 text-codiq-text-muted">{t("deliveryRates.from.hint")}</p>
      <Notice tone={said?.tone ?? "success"} className="mb-4" testId="free-from-said">
        {said?.text}
      </Notice>
      {from === undefined ? null : (
        <form className="flex flex-wrap items-center gap-2" onSubmit={submit}>
          <label htmlFor="free-from-amount" className="text-sm font-bold text-codiq-text">
            {t("deliveryRates.from.label")}
          </label>
          <TextField
            id="free-from-amount"
            data-testid="free-from-amount"
            inputMode="numeric"
            dir="ltr"
            className="w-32 text-left font-semibold"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <Button type="submit" size="sm" disabled={busy || !draft.trim()}>
            {t("deliveryRates.from.save")}
          </Button>
          {from ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              data-testid="free-from-stop"
              disabled={busy}
              onClick={() => void save(null)}
            >
              {t("deliveryRates.from.stop")}
            </Button>
          ) : null}
        </form>
      )}
    </Card>
  );
}
