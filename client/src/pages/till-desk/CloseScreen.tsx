/** ق-523 — the end of the shift: count first, then see what the drawer should hold. */
import { useLocation } from "wouter";
import {
  type Day,
  type DayClose,
  DaySheet,
  differenceText,
} from "@/components/till-paper/DaySheet";
import { DaySlip } from "@/components/till-paper/DaySlip";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { clock } from "@/lib/locale";
import { salesPhrase } from "../till/shared";
import { CountDrawer, Labelled } from "./CountDrawer";
import { type CloseView, useClose } from "./use-close";
import type { Desk } from "./use-desk";

export function CloseScreen({ desk }: { desk: Desk }) {
  const view = useClose(desk);
  return (
    <div className="mx-auto max-w-[620px]">
      <Card className="space-y-5">
        {view.closed ? (
          <DayClosed desk={desk} day={view.closed} />
        ) : (
          <>
            <Waiting desk={desk} />
            <CountDrawer view={view} />
            {view.offline && (
              <Notice tone="warning" testId="day-offline">
                {t("day.offline")}
              </Notice>
            )}
            <Notice tone="danger" testId="day-refused">
              {view.refused}
            </Notice>
            {view.day ? (
              <Compared view={view} day={view.day} waiting={desk.queueState.pending > 0} />
            ) : (
              <Compare view={view} />
            )}
          </>
        )}
      </Card>
    </div>
  );
}

/** Sales of this device that are in the drawer and not in the sums. */
function Waiting({ desk: { queueState } }: { desk: Desk }) {
  const { pending, waitingForOthers, failed } = queueState;
  return (
    <>
      {pending > 0 && (
        <Notice tone="warning" testId="day-waiting">
          {t("day.waiting", { sales: salesPhrase(pending) })}{" "}
          {waitingForOthers > 0 && t("day.waitingOthers", { sales: salesPhrase(waitingForOthers) })}
        </Notice>
      )}
      {failed > 0 && (
        <Notice tone="warning" testId="day-failed">
          {t("day.failed", { sales: salesPhrase(failed) })}
        </Notice>
      )}
    </>
  );
}

function Compare({ view }: { view: CloseView }) {
  return (
    <div className="space-y-2">
      <Button
        className="w-full font-bold"
        disabled={view.busy || view.missing}
        data-testid="day-compare"
        onClick={() => void view.compare()}
      >
        {t(view.busy ? "day.comparing" : "day.compare")}
      </Button>
      {view.missing && (
        <p className="text-center text-xs text-codiq-text-muted">{t("day.openingFirst")}</p>
      )}
    </div>
  );
}

function Result({ day }: { day: Day }) {
  const difference = differenceText(day);
  return (
    <Notice tone={difference ? "warning" : "success"} testId="day-result">
      <b>{difference ?? t("day.even")}</b>
    </Notice>
  );
}

function Compared({ view, day, waiting }: { view: CloseView; day: Day; waiting: boolean }) {
  const { reason, setReason } = view.drawer;
  const different = day.expectedIqd !== day.countedIqd;
  const silent = different && !reason.trim();
  return (
    <div className="space-y-4">
      <DaySheet day={day} />
      <Result day={day} />
      {different && (
        <Labelled label={t("day.why")} hint={silent ? t("day.whyFirst") : undefined}>
          <TextField
            maxLength={80}
            data-testid="day-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </Labelled>
      )}
      <Button
        className="w-full font-bold"
        disabled={view.busy || waiting || silent}
        data-testid="day-close"
        onClick={() => void view.close()}
      >
        {t(view.busy ? "day.closing" : "day.close")}
      </Button>
    </div>
  );
}

function DayClosed({ desk, day }: { desk: Desk; day: DayClose }) {
  const [, navigate] = useLocation();
  const { look, cashier, print } = desk.printer;
  const paper = { day, look, cashier, device: desk.device?.label ?? "" };
  return (
    <div className="space-y-4" data-testid="day-done">
      <h2 className="text-center text-lg font-bold">{t("day.closed")}</h2>
      <Result day={day} />
      <DaySheet day={day} goods />
      {day.reason && <p className="text-sm">{t("day.whySaid", { reason: day.reason })}</p>}
      <p className="text-sm text-codiq-text-muted">
        {t("day.closedBy", { time: clock(day.closedAt), name: cashier })}
      </p>
      <Button
        className="w-full font-bold"
        data-testid="day-print"
        onClick={() => print(<DaySlip {...paper} />)}
      >
        {t("day.print")}
      </Button>
      <Button
        variant="outline"
        className="w-full font-bold"
        data-testid="day-new"
        onClick={() => navigate(desk.till)}
      >
        {t("day.new")}
      </Button>
    </div>
  );
}
