/** ق-522 — the receipt: scanned, typed, or picked from the last sales. */
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { dayTime, iqd } from "@/lib/locale";
import { piecesPhrase } from "../till/shared";
import type { Sale } from "./shared";
import type { ReturnView } from "./use-return";

export function FindSale({ finder }: { finder: ReturnView["finder"] }) {
  const [typed, setTyped] = useState("");
  const { several, last, failure, offline, busy, find, choose } = finder;
  return (
    <div className="space-y-4">
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          void find(typed);
          // The next scan replaces this one.
          event.currentTarget.querySelector("input")?.select();
        }}
      >
        <label className="block space-y-1.5 text-sm font-semibold">
          <span>{t("back.find")}</span>
          <TextField
            autoFocus
            dir="ltr"
            autoComplete="off"
            maxLength={60}
            data-testid="return-number"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
        </label>
        {offline && (
          <Notice tone="warning" testId="return-offline">
            {t("back.offline")} {t("back.offlineMore")}
          </Notice>
        )}
        <Notice tone="danger" testId="return-missing">
          {failure}
        </Notice>
        <Button
          type="submit"
          className="w-full font-bold"
          disabled={busy}
          data-testid="return-open"
        >
          {t(busy ? "back.opening" : "back.open")}
        </Button>
      </form>
      {several.length > 0 ? (
        <SaleList title={t("back.several")} sales={several} choose={choose} />
      ) : (
        !!last?.length && (
          <SaleList title={t("back.last")} hint={t("back.lastHint")} sales={last} choose={choose} />
        )
      )}
    </div>
  );
}

type ListProps = { title: string; hint?: string; sales: Sale[]; choose: (sale: Sale) => void };

function SaleList({ title, hint, sales, choose }: ListProps) {
  return (
    <section>
      <h2 className="text-sm font-bold">{title}</h2>
      {hint && <p className="mt-1 text-xs text-codiq-text-muted">{hint}</p>}
      <ul className="mt-2 divide-y divide-codiq-border" data-testid="return-sales">
        {sales.map((sale) => (
          <li key={sale.orderId}>
            <button
              type="button"
              disabled={sale.closed}
              data-testid={`return-sale-${sale.number}`}
              onClick={() => choose(sale)}
              className="flex w-full items-center justify-between gap-3 rounded-xl px-2 py-3 text-start enabled:hover:bg-codiq-surface-sunken disabled:opacity-60"
            >
              <span>
                <bdi dir="ltr" className="block text-sm font-bold">
                  {sale.number}
                </bdi>
                <span className="text-xs text-codiq-text-muted">
                  {dayTime(sale.soldAt)} · {piecesPhrase(sale.pieces)}
                </span>
              </span>
              {sale.closed ? (
                <Badge>{t("back.allReturned")}</Badge>
              ) : (
                <span className="text-sm font-bold tabular-nums">{iqd(sale.totalIqd)}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
