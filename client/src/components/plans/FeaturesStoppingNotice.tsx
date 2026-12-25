/**
 * ق-511 — over every screen of the dashboard while a smaller plan leaves some features a day to
 * stop on: which, and when. The mail says the same (features-stopping-message.ts).
 */
import "@/i18n/for-plans"; // first: its words
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { day } from "@/lib/locale";
import { useStorePage } from "@/lib/may";

export type FeaturesStopping = { stopsAt: string; features: string[] };

const together = new Intl.ListFormat("ar", { type: "conjunction" });

export function FeaturesStoppingNotice(props: { rows: FeaturesStopping[]; storeSlug: string }) {
  const [, navigate] = useLocation();
  const plansPage = useStorePage(props.storeSlug)("settings/subscription");
  return (
    <Notice tone="warning" testId="features-stopping">
      <span className="flex flex-wrap items-center gap-3">
        <span className="min-w-0 flex-1 basis-60 leading-6">
          {props.rows.map(({ stopsAt, features }) => (
            <span className="block" key={stopsAt}>
              {t("plans.stopping", { features: together.format(features), day: day(stopsAt) })}
            </span>
          ))}
          <span className="block">{t("plans.stoppingKept")}</span>
        </span>
        <Button size="sm" onClick={() => navigate(plansPage)}>
          {t("plans.stoppingCompare")}
        </Button>
      </span>
    </Notice>
  );
}
