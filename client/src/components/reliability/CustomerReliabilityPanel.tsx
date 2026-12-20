/**
 * ق-365 — «موثوقيّة الزبون», its own menu: type a phone, see how often it took its parcels across
 * every Codiq store. Opened by the top plan; on another plan the screen stays, greyed under
 * PlanGate's «ترقية», and the server refuses the lookup (PLAN_FEATURE_LOCKED).
 */
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { reliabilityView, type ReliabilityView } from "@/lib/customer-reliability";
import { ReliabilityCheck } from "./ReliabilityCheck";

const FIELD =
  "w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3 py-2.5 text-sm text-codiq-text outline-none focus:border-codiq-accent focus:ring-4 focus:ring-codiq-accent/10";

export function CustomerReliabilityPanel({ storeSlug }: { storeSlug: string }) {
  const [phone, setPhone] = useState("");
  const [view, setView] = useState<ReliabilityView | null>(null);
  useEffect(() => {
    let live = true;
    reliabilityView(storeSlug)
      .then((answer) => live && setView(answer))
      .catch(() => live && setView(null));
    return () => {
      live = false;
    };
  }, [storeSlug]);
  return (
    <section
      data-testid="customer-reliability"
      className="max-w-2xl space-y-4 rounded-3xl border border-codiq-border bg-codiq-surface p-5"
    >
      <h2 className="text-lg font-bold text-codiq-text">{t("reliability.title")}</h2>
      <p className="text-sm leading-7 text-codiq-text-muted">{t("reliability.intro")}</p>
      <label className="block">
        <span className="mb-1.5 block text-xs font-bold text-codiq-text-secondary">
          {t("reliability.phone")}
        </span>
        <input
          data-testid="reliability-phone"
          inputMode="tel"
          placeholder="07xxxxxxxxx"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          className={FIELD}
        />
      </label>
      <ReliabilityCheck
        storeSlug={storeSlug}
        phone={phone}
        source="lookup"
        label={t("reliability.check")}
        dailyLimit={view?.dailyLimit}
      />
    </section>
  );
}
