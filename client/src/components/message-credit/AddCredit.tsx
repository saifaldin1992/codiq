/**
 * ق-517 — a sale of codes: which merchant, how many, and that his money has come. What is in the
 * form is one sale: a second press, or one after a lost answer, sends the same `requestId`.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { SelectField, TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { useAct } from "@/hooks/useAct";
import { t } from "@/i18n";
import { dashboardApi } from "@/lib/dashboard-api";
import { iqd } from "@/lib/locale";
import { countedCodes } from "./codes";
import { PACK, type CreditMerchant } from "./owner-types";
import { Section } from "./parts";

const LABEL = "grid gap-1.5 text-sm font-semibold text-codiq-text";
const emptySale = () => ({
  ...{ merchantId: "", units: PACK, paid: false },
  requestId: crypto.randomUUID(),
});
type Sale = ReturnType<typeof emptySale>;

function useSale(packPriceIqd: number, onChange: () => void) {
  const [sale, setSale] = useState(emptySale);
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const { busy, act } = useAct(setFailure);
  const priceOf = (units: number) => (packPriceIqd * units) / PACK;
  const change = (part: Partial<Omit<Sale, "requestId">>) => {
    setDone(null);
    setFailure(null);
    setSale((now) => ({ ...now, ...part, requestId: crypto.randomUUID() }));
  };
  const send = async (name: string) => {
    const { merchantId, units, requestId } = sale;
    setFailure(null);
    const written = await act(() =>
      dashboardApi("/api/platform/message-credit/topups", {
        method: "POST",
        body: JSON.stringify({
          ...{ merchantId, units, requestId },
          ...{ priceIqd: priceOf(units), paymentReceived: true },
        }),
      })
    );
    if (written) {
      setDone(t("credit.add.done", { count: countedCodes(units), name }));
      setSale(emptySale());
    }
    // A refusal is read again too: the price on this screen may be an older one.
    onChange();
  };
  return { sale, change, send, busy, failure, done, priceOf };
}

function Packs(props: {
  chosen: number;
  priceOf: (units: number) => number;
  onChoose: (units: number) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {[PACK, 2 * PACK].map((units) => (
        <Chip
          key={units}
          on={props.chosen === units}
          onClick={() => props.onChoose(units)}
          data-testid={`credit-pack-${units}`}
        >
          {t("credit.add.pack", { count: countedCodes(units), price: iqd(props.priceOf(units)) })}
        </Chip>
      ))}
    </div>
  );
}

export function AddCredit(props: {
  words: string;
  onWords: (words: string) => void;
  merchants: readonly CreditMerchant[];
  packPriceIqd: number;
  onChange: () => void;
}) {
  const { sale, change, send, busy, failure, done, priceOf } = useSale(
    props.packPriceIqd,
    props.onChange
  );
  const chosen = props.merchants.find((merchant) => merchant.id === sale.merchantId);
  return (
    <Section title={t("credit.add")} testId="credit-add">
      <TextField
        type="search"
        value={props.words}
        onChange={(event) => props.onWords(event.target.value)}
        placeholder={t("credit.add.find")}
        aria-label={t("credit.add.find")}
        data-testid="credit-find"
      />
      <label className={LABEL}>
        {t("credit.add.who")}
        <SelectField
          value={chosen?.id ?? ""}
          onChange={(event) => change({ merchantId: event.target.value })}
          disabled={busy}
          data-testid="credit-who"
        >
          <option value="">{t("credit.add.pick")}</option>
          {props.merchants.map((merchant) => (
            <option key={merchant.id} value={merchant.id}>
              {merchant.name}
            </option>
          ))}
        </SelectField>
      </label>
      <Packs chosen={sale.units} priceOf={priceOf} onChoose={(units) => change({ units })} />
      <label className="flex items-center gap-2 text-sm text-codiq-text">
        <input
          type="checkbox"
          checked={sale.paid}
          onChange={(event) => change({ paid: event.target.checked })}
          disabled={busy}
          data-testid="credit-paid"
        />
        {t("credit.add.paid")}
      </label>
      <Button
        disabled={busy || !sale.paid || !chosen}
        onClick={() => chosen && void send(chosen.name)}
        data-testid="credit-give"
      >
        {t("credit.add.do")}
      </Button>
      <Notice tone="danger">{failure}</Notice>
      <Notice tone="success" testId="credit-done">
        {done}
      </Notice>
    </Section>
  );
}
