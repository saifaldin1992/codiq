/**
 * ق-365 — «موثوقيّة الزبون», its own menu: type a phone, see how often it took its parcels across
 * every Codiq store. Opened by the top plan; on another plan the screen stays, greyed under
 * PlanGate's «ترقية», and the server refuses the lookup (PLAN_FEATURE_LOCKED).
 */
import "@/i18n/for-store-desk";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { reliabilityView, type ReliabilityView } from "@/lib/customer-reliability";
import { ReliabilityCheck } from "./ReliabilityCheck";
import { TextField } from "@/components/ui/field";
import { Card } from "@/components/ui/card";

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
    <Card
      as="section"
      look="lg line"
      data-testid="customer-reliability"
      className="max-w-2xl space-y-4"
    >
      <h2 className="text-lg font-bold text-codiq-text">{t("reliability.title")}</h2>
      <p className="text-sm leading-7 text-codiq-text-muted">{t("reliability.intro")}</p>
      <label className="block">
        <span className="mb-1.5 block text-xs font-bold text-codiq-text-secondary">
          {t("reliability.phone")}
        </span>
        <TextField
          data-testid="reliability-phone"
          inputMode="tel"
          placeholder="07xxxxxxxxx"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
        />
      </label>
      <ReliabilityCheck
        storeSlug={storeSlug}
        phone={phone}
        source="lookup"
        label={t("reliability.check")}
        dailyLimit={view?.dailyLimit}
      />
    </Card>
  );
}
