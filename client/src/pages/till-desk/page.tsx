/** ق-522 — the pages opened from the till's top line; «رجوع» lands on the sale as it was left. */
import "@/i18n/for-till-desk"; // first: its words
import { ArrowRight } from "lucide-react";
import { useLocation, useParams } from "wouter";
import { PrintPaper } from "@/components/till-paper/PrintPaper";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { LoadingLine } from "@/components/ui/loading-line";
import { t } from "@/i18n";
import { ReturnScreen } from "./ReturnScreen";
import { type Desk, useDesk } from "./use-desk";

export default function TillDeskPage() {
  const { storeSlug } = useParams<{ storeSlug: string }>();
  const desk = useDesk(storeSlug ?? "");
  const [, navigate] = useLocation();
  return (
    <div className="min-h-screen bg-codiq-canvas text-codiq-text">
      <header className="sticky top-0 z-40 border-b border-codiq-border bg-codiq-surface">
        <div className="mx-auto flex max-w-[1100px] items-center justify-between gap-3 px-4 py-3">
          <Button
            variant="outline"
            size="sm"
            data-testid="desk-back"
            onClick={() => navigate(`/merchant/stores/${encodeURIComponent(desk.slug)}/till`)}
          >
            <ArrowRight className="h-4 w-4" /> {t("desk.back")}
          </Button>
          <h1 className="text-base font-bold">{t("back.title")}</h1>
          <Badge tone="accent">{desk.device?.label ?? "—"}</Badge>
        </div>
      </header>
      <main className="mx-auto max-w-[1100px] p-4 sm:p-6">
        <DeskBody desk={desk} />
      </main>
      <PrintPaper job={desk.printer.printJob} />
    </div>
  );
}

function DeskBody({ desk }: { desk: Desk }) {
  if (!desk.ready) return <LoadingLine />;
  if (!desk.device) return <Notice tone="warning">{t("desk.noDevice")}</Notice>;
  return <ReturnScreen desk={desk} />;
}
