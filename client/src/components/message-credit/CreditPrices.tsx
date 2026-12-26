/**
 * ق-517 — the prices, and what each leaves the owner in one code. He is warned under three dinars;
 * a team member reads them without the button.
 */
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { useAct } from "@/hooks/useAct";
import { t } from "@/i18n";
import { dashboardApi } from "@/lib/dashboard-api";
import { LOCALE } from "@/lib/locale";
import { usePlatformMay } from "@/lib/platform-may";
import { useTyped } from "@/lib/use-typed";
import { decimalNumber, wholeNumber } from "@/lib/whole-number";
import { PACK, type CreditSettings } from "./owner-types";
import { Row, Section } from "./parts";

const FIELDS = [
  ["packPriceIqd", "credit.prices.pack"],
  ["smsUnits", "credit.prices.units"],
  ["trialCodes", "credit.prices.trial"],
  ["startGiftCodes", "credit.prices.startGift"],
  ["whatsappCostIqd", "credit.prices.whatsapp"],
  ["smsCostIqd", "credit.prices.sms"],
] as const;
type Field = (typeof FIELDS)[number][0];
/** The company's prices may wait for the day it tells them. */
const MAY_WAIT: readonly Field[] = ["whatsappCostIqd", "smsCostIqd"];
/** A free month may bring no codes at all, and a finished path no gift. */
const MAY_BE_NONE: readonly Field[] = ["trialCodes", "startGiftCodes"];
const ENOUGH = 3;
/** The company's price for a message may hold a fraction of a dinar; the rest are whole. */
const read = (field: Field, text: string) =>
  MAY_WAIT.includes(field) ? decimalNumber(text) : wholeNumber(text);

const fraction = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });
const written = (saved: CreditSettings) =>
  Object.fromEntries(FIELDS.map(([field]) => [field, String(saved[field] ?? "")])) as Record<
    Field,
    string
  >;

/** What a code's price leaves after the company's; null while either is not written. */
function gainsOf(typed: Record<Field, string>) {
  const now = (field: Field) => read(field, typed[field]) || null;
  const pack = now("packPriceIqd");
  const left = (cost: number | null, units: number | null) =>
    pack && cost && units ? pack / PACK - cost / units : null;
  return {
    whatsapp: left(now("whatsappCostIqd"), 1),
    sms: left(now("smsCostIqd"), now("smsUnits")),
  };
}

function Gain({ typed }: { typed: Record<Field, string> }) {
  const gains = Object.entries(gainsOf(typed)) as ["whatsapp" | "sms", number | null][];
  const known = gains.flatMap(([, gain]) => (gain === null ? [] : [gain]));
  const small = known.some((gain) => gain < ENOUGH);
  return (
    <>
      <ul>
        {gains.map(([channel, gain]) =>
          gain === null ? null : (
            <Row key={channel} testId={`credit-gain-${channel}`} name={t(`credit.gain.${channel}`)}>
              <Badge tone={gain < ENOUGH ? "danger" : "success"}>
                {t(gain < 0 ? "money.minus" : "money.iqd", {
                  amount: fraction.format(Math.abs(gain)),
                })}
              </Badge>
            </Row>
          )
        )}
      </ul>
      {known.length < gains.length ? (
        <p className="text-xs leading-6 text-codiq-text-muted">{t("credit.gain.unknown")}</p>
      ) : null}
      <Notice tone="danger" testId="credit-gain-small">
        {small && t("credit.gain.small")}
      </Notice>
      <Notice tone="success">
        {!small && known.length === gains.length && t("credit.gain.fine")}
      </Notice>
    </>
  );
}

function usePrices(saved: CreditSettings, onSaved: () => void) {
  const [typed, write] = useTyped(written(saved));
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const { busy, act } = useAct(setFailure);
  const save = async () => {
    setFailure(null);
    setDone(false);
    const body: Partial<Record<Field, number | null>> = {};
    for (const [field, word] of FIELDS) {
      const value = read(field, typed[field]);
      const waits = MAY_WAIT.includes(field) && !typed[field].trim();
      const none = MAY_BE_NONE.includes(field) && value === 0;
      if (!value && !waits && !none)
        return setFailure(t("credit.prices.wrong", { field: t(word) }));
      body[field] = value;
    }
    const kept = await act(() =>
      dashboardApi("/api/platform/message-credit/settings", {
        method: "PUT",
        body: JSON.stringify(body),
      })
    );
    if (!kept) return;
    setDone(true);
    onSaved();
  };
  const change = (field: Field, value: string) => {
    setDone(false);
    write((now) => ({ ...now, [field]: value }));
  };
  return { typed, change, save, busy, failure, done };
}

export function CreditPrices(props: { saved: CreditSettings; onSaved: () => void }) {
  const { typed, change, save, busy, failure, done } = usePrices(props.saved, props.onSaved);
  const owner = usePlatformMay()("owner");
  return (
    <Section title={t("credit.prices")} testId="credit-prices">
      <p className="text-xs leading-6 text-codiq-text-muted">{t("credit.prices.hint")}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map(([field, word]) => (
          <label key={field} className="grid content-end gap-1.5 text-xs font-semibold">
            {t(word)}
            <TextField
              inputMode="numeric"
              value={typed[field]}
              onChange={(event) => change(field, event.target.value)}
              disabled={busy || !owner}
              data-testid={`credit-price-${field}`}
            />
          </label>
        ))}
      </div>
      <Gain typed={typed} />
      {owner ? (
        <Button onClick={() => void save()} disabled={busy} data-testid="credit-prices-save">
          {t("credit.prices.save")}
        </Button>
      ) : null}
      <Notice tone="danger">{failure}</Notice>
      <Notice tone="success" testId="credit-prices-saved">
        {done && t("credit.prices.saved")}
      </Notice>
    </Section>
  );
}
