/** What is said and done about every governorate at once: the review, the warning, one price. */
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { arDeliveryDays as days } from "@/i18n/ar-delivery-days";
import { numberFormat } from "@/lib/locale";
import { wholeNumber } from "@/lib/whole-number";
import type { Rate } from "./use-rates";

type SaveAll = (path: string, init: RequestInit, done: string) => Promise<boolean>;

/** ق-476: the store sells at suggested prices until its merchant changes them or says yes. */
export function SuggestedNote(props: { rates: Rate[]; busy: boolean; saveAll: SaveAll }) {
  if (!props.rates.some((rate) => rate.isSuggested)) return null;
  return (
    <div
      data-testid="delivery-suggested"
      className="flex flex-wrap items-center gap-3 rounded-2xl bg-codiq-warning-soft px-4 py-3"
    >
      <p className="min-w-0 flex-1 basis-60 text-sm font-semibold leading-6 text-codiq-warning">
        {t("deliveryRates.review")}
      </p>
      <Button
        type="button"
        size="sm"
        data-testid="delivery-accept"
        disabled={props.busy}
        onClick={() =>
          void props.saveAll("/accept", { method: "POST" }, t("deliveryRates.accepted"))
        }
      >
        {t("deliveryRates.accept")}
      </Button>
    </div>
  );
}

/** Enabled at zero is free delivery: allowed, and never silent. */
export function FreeNote({ rates }: { rates: Rate[] }) {
  const count = rates.filter((rate) => rate.isEnabled && rate.amountIqd === 0).length;
  return (
    <Notice tone="warning" testId="delivery-free-count">
      {count ? t("deliveryRates.freeCount", { count: numberFormat.format(count) }) : null}
    </Notice>
  );
}

/** ع-5: one price on every row in one request, and every row switched on with it. */
export function ApplyToAll(props: {
  busy: boolean;
  saveAll: SaveAll;
  onInvalid: (message: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const amountIqd = wholeNumber(draft);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (amountIqd === null) return props.onInvalid(t("deliveryRates.badAmount"));
    const done = t("deliveryRates.all.done", { amount: numberFormat.format(amountIqd) });
    const init = { method: "PUT", body: JSON.stringify({ amountIqd }) };
    if (await props.saveAll("", init, done)) setDraft("");
  }

  return (
    <form
      data-testid="delivery-apply-all"
      className="flex flex-wrap items-center gap-2 rounded-2xl bg-codiq-surface-sunken px-4 py-3"
      onSubmit={(event) => void submit(event)}
    >
      <label htmlFor="delivery-all-amount" className="text-sm font-bold text-codiq-text">
        {t("deliveryRates.all.label")}
      </label>
      <TextField
        id="delivery-all-amount"
        data-testid="delivery-all-amount"
        type="number"
        min={0}
        step={250}
        inputMode="numeric"
        className="w-28 text-left font-semibold"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <Button type="submit" size="sm" disabled={!draft.trim() || props.busy}>
        {t("deliveryRates.all.button")}
      </Button>
      <p className="basis-full text-xs text-codiq-text-muted">{t("deliveryRates.all.hint")}</p>
      {amountIqd === 0 ? (
        <p
          className="basis-full text-xs font-bold text-codiq-warning"
          data-testid="delivery-all-free"
        >
          {t("deliveryRates.all.free")}
        </p>
      ) : null}
      <p className="basis-full text-xs text-codiq-text-muted">{days.hint}</p>
    </form>
  );
}
