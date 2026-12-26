/** ق-522 — the pages opened from the till's top line; «رجوع» lands on the sale as it was left. */
import "@/i18n/for-till-desk"; // first: its words
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { useLocation, useParams } from "wouter";
import { PrintPaper } from "@/components/till-paper/PrintPaper";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { LoadingLine } from "@/components/ui/loading-line";
import { t } from "@/i18n";
import { CloseScreen } from "./CloseScreen";
import { ReturnScreen } from "./ReturnScreen";
import { type Desk, useDesk } from "./use-desk";

export default function TillDeskPage() {
  const { storeSlug, desk: which } = useParams<{ storeSlug: string; desk: string }>();
  const Screen = which === "close" ? CloseScreen : ReturnScreen;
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
            onClick={() => navigate(desk.till)}
          >
            <ArrowRight className="h-4 w-4" /> {t("desk.back")}
          </Button>
          <h1 className="text-base font-bold">
            {t(which === "close" ? "till.close" : "back.title")}
          </h1>
          <Badge tone="accent">{desk.device?.label ?? "—"}</Badge>
        </div>
      </header>
      <main className="mx-auto max-w-[1100px] p-4 sm:p-6">
        <DeskBody desk={desk} Screen={Screen} />
      </main>
      <PrintPaper job={desk.printer.printJob} />
    </div>
  );
}

type BodyProps = { desk: Desk; Screen: (props: { desk: Desk }) => ReactNode };

function DeskBody({ desk, Screen }: BodyProps) {
  if (!desk.ready) return <LoadingLine />;
  if (!desk.device) return <Notice tone="warning">{t("desk.noDevice")}</Notice>;
  return <Screen desk={desk} />;
}
