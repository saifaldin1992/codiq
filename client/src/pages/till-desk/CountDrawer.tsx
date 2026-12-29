/** ق-523 — the notes in the drawer, and what was taken out of it. */
import type { ReactNode } from "react";
import { TextField } from "@/components/ui/field";
import { t } from "@/i18n";
import { iqd, num } from "@/lib/locale";
import { toAsciiDigits } from "@shared/text/digits";
import { wholeNumber } from "@/lib/whole-number";
import { type CloseView, NOTES } from "./use-close";

const digits = (typed: string) => toAsciiDigits(typed).replace(/\D/g, "");

type AmountProps = {
  label: string;
  hint: string;
  value: string;
  testId: string;
  onType: (typed: string) => void;
};

function Amount({ label, hint, value, testId, onType }: AmountProps) {
  return (
    <Labelled label={label} hint={hint}>
      <TextField
        inputMode="numeric"
        autoComplete="off"
        maxLength={10}
        placeholder="0"
        data-testid={testId}
        value={value}
        onChange={(event) => onType(digits(event.target.value))}
      />
    </Labelled>
  );
}

export function Labelled(props: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5 text-sm font-semibold">
      <span>{props.label}</span>
      {props.children}
      {props.hint && (
        <span className="block text-xs font-normal text-codiq-text-muted">{props.hint}</span>
      )}
    </label>
  );
}

export function CountDrawer({ view: { drawer, firstTime } }: { view: CloseView }) {
  return (
    <>
      <div>
        <h2 className="text-lg font-bold">{t("day.count")}</h2>
        <p className="mt-1 text-xs text-codiq-text-muted">{t("day.countHint")}</p>
      </div>
      <ul className="space-y-2">
        {NOTES.map((note, index) => (
          <li key={note} className="grid grid-cols-[4.5rem_6rem_1fr] items-center gap-3 text-sm">
            <span className="font-bold tabular-nums">{num(note)}</span>
            <TextField
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              placeholder="0"
              aria-label={t("day.note", { note: num(note) })}
              data-testid={`day-note-${note}`}
              className="text-center tabular-nums"
              value={drawer.counts[index]}
              onChange={(event) => drawer.setCount(index, digits(event.target.value))}
            />
            <span className="text-end tabular-nums text-codiq-text-muted">
              {num(note * (wholeNumber(drawer.counts[index]) ?? 0))}
            </span>
          </li>
        ))}
      </ul>
      <p className="flex items-center justify-between gap-3">
        <b>{t("day.sum")}</b>
        <span className="font-display text-3xl font-extrabold tabular-nums" data-testid="day-sum">
          {iqd(drawer.countedIqd)}
        </span>
      </p>
      {firstTime && (
        <Amount
          label={t("day.openingAsk")}
          hint={t("day.openingHint")}
          testId="day-opening"
          value={drawer.opening}
          onType={drawer.setOpening}
        />
      )}
      <Amount
        label={t("day.taken")}
        hint={t("day.takenHint")}
        testId="day-taken"
        value={drawer.taken}
        onType={drawer.setTaken}
      />
    </>
  );
}
