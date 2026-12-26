/** ق-529 — «الدخول والمحاولات»: who tried with a wrong password, and the devices open now. */
import "@/i18n/for-platform-monitoring"; // first: its words
import { useState } from "react";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { usePanelRead } from "@/hooks/usePanelRead";
import { t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";
import { num } from "@/lib/locale";
import { OpenDevices } from "./open-devices";
import { Columns, Figure, HowItWorks, Part } from "./pieces";
import type { SignInGroup, SignInsView } from "./sign-in-types";
import { TriedAccounts } from "./tried-accounts";

const HOW: MessageKey[] = [
  "monitor.signIns.how.1",
  "monitor.signIns.how.2",
  "monitor.signIns.how.3",
  "monitor.signIns.how.4",
];

/** The three numbers and the devices are the same whichever accounts are listed. */
export function SignInsPanel() {
  const [who, setWho] = useState<SignInGroup>("all");
  const read = usePanelRead<SignInsView>(`/api/platform/monitoring/sign-ins?who=${who}`, "signIns");
  if (read.unread) return <NotRead why={read.unread} onRetry={() => void read.reload()} />;
  if (!read.view) return <LoadingLine />;
  const { day, accounts, devices } = read.view;
  return (
    <Columns
      main={
        <>
          <Part title={t("monitor.day")} testId="sign-in-day">
            <div className="grid gap-2 sm:grid-cols-3">
              <Figure value={num(day.tries)} label={t("monitor.dayTries")} />
              <Figure value={num(day.stopped)} label={t("monitor.dayStopped")} />
              <Figure value={num(day.newDevices)} label={t("monitor.dayNew")} />
            </div>
          </Part>
          <TriedAccounts accounts={accounts} who={who} choose={setWho} reload={read.reload} />
        </>
      }
      side={
        <>
          <OpenDevices devices={devices} reload={read.reload} />
          <HowItWorks lines={HOW} />
        </>
      }
    />
  );
}
