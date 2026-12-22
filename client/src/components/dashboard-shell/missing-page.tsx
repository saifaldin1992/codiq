/** ق-380 — a dashboard address with no page behind it: the way back, inside the shell. */
import { Button } from "@/components/ui/button";
import { PanelCard } from "@/components/ui/panel-card";
import { t } from "@/i18n";

export function MissingPage({ goHome }: { goHome: () => void }) {
  return (
    <PanelCard className="max-w-[760px]" testId="dashboard-missing-page">
      <Button type="button" className="rounded-full" onClick={goHome}>
        {t("notFound.home")}
      </Button>
    </PanelCard>
  );
}
