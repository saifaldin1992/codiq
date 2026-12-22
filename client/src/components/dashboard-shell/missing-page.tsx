/** ق-380 — a dashboard address with no page behind it: the way back, inside the shell. */
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";

export function MissingPage({ goHome }: { goHome: () => void }) {
  return (
    <Card look="xl" className="max-w-[760px]" data-testid="dashboard-missing-page">
      <Button type="button" onClick={goHome}>
        {t("notFound.home")}
      </Button>
    </Card>
  );
}
