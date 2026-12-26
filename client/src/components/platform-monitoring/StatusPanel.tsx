/** ق-529 — «الحالة والأعطال»: what works now and what does not, where, and for how many stores. */
import "@/i18n/for-platform-monitoring"; // first: its words
import { RefreshButton } from "@/components/RefreshButton";
import { Badge } from "@/components/ui/badge";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { usePanelRead } from "@/hooks/usePanelRead";
import { t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";
import { dayTime } from "@/lib/locale";
import type { LightColour } from "@/lib/platform-light";
import { faultWord } from "./fault-word";
import { ago, counted, lasting } from "@/lib/when-words";
import { useWhileSeen } from "@/lib/while-seen";
import { TellOver } from "./announce";
import { FaultCard } from "./fault-card";
import { Lamp, LightCard } from "./light";
import { Columns, HowItWorks, Part, Row, Rows } from "./pieces";
import type { EndedCase, StatusView } from "./status-types";

const PARTS = ["shop", "market", "desk", "till", "search", "mail", "jobs", "copy"];
const COLOURS: LightColour[] = ["green", "yellow", "red"];
const EVERY_MS = 60_000;

function Ended({ ended }: { ended: EndedCase[] }) {
  const lines = (one: EndedCase) => {
    const at = dayTime(one.openedAt);
    if (one.openedAt === one.closedAt) return t("monitor.passing", { at });
    return t("monitor.lasted", { at, long: lasting(one.openedAt, one.closedAt) });
  };
  return (
    <Part title={t("monitor.ended")} testId="ended-faults">
      {ended.length ? (
        <Rows>
          {ended.map((one) => (
            <Row
              key={one.id}
              title={t(faultWord(one))}
              lines={[lines(one)]}
              end={
                <Badge tone="success">
                  {one.storeCount
                    ? counted("monitor.stores", one.storeCount)
                    : t("monitor.finished")}
                </Badge>
              }
            />
          ))}
        </Rows>
      ) : (
        <p className="text-sm text-codiq-text-muted">{t("monitor.endedNone")}</p>
      )}
    </Part>
  );
}

function Parts({ status }: { status: StatusView }) {
  const wrong = (part: string) => status.cases.find((one) => one.part === part);
  const shown = wrong("office") ? [...PARTS, "office"] : PARTS;
  const line = (part: string) => {
    const about = wrong(part);
    if (about) return t(faultWord(about));
    if (part === "jobs" && status.late === "jobs") return t("light.late.jobs");
    if (part !== "copy") return t("monitor.partWorks");
    return status.lastCopyAt
      ? t("monitor.lastCopy", { when: ago(status.lastCopyAt) })
      : t("monitor.noCopy");
  };
  const colour = (part: string): LightColour =>
    wrong(part)?.colour ?? (part === "jobs" && status.late === "jobs" ? "yellow" : "green");
  return (
    <Part title={t("monitor.parts")} testId="platform-parts">
      <Rows>
        {shown.map((part) => (
          <Row
            key={part}
            testId={`part-${part}-${colour(part)}`}
            mark={<Lamp colour={colour(part)} />}
            title={t(`monitor.part.${part}` as MessageKey)}
            lines={[line(part)]}
          />
        ))}
      </Rows>
    </Part>
  );
}

const Colours = () => (
  <Part title={t("monitor.colours")}>
    <Rows>
      {COLOURS.map((colour) => (
        <Row
          key={colour}
          mark={<Lamp colour={colour} />}
          title={t(`monitor.${colour}`)}
          lines={[t(`monitor.${colour}.when`)]}
        />
      ))}
    </Rows>
  </Part>
);

const HOW: MessageKey[] = [
  "monitor.status.how.1",
  "monitor.status.how.2",
  "monitor.status.how.3",
  "monitor.status.how.4",
  "monitor.status.how.5",
];

export function StatusPanel() {
  const read = usePanelRead<StatusView>("/api/platform/monitoring/status", "status");
  useWhileSeen(EVERY_MS, read.reload);
  const status = read.view;
  if (read.unread) return <NotRead why={read.unread} onRetry={() => void read.reload()} />;
  if (!status) return <LoadingLine />;
  const { cases, announced } = status;
  const gone = announced.filter((one) => !cases.some(({ subject }) => subject === one.subject));
  return (
    <Columns
      main={
        <>
          <LightCard light={status}>
            <RefreshButton iconOnly onClick={() => void read.reload()} />
          </LightCard>
          {gone.map((one) => (
            <TellOver key={one.id} announced={one} gone show={read.setView} />
          ))}
          {cases.map((one) => (
            <FaultCard
              key={one.subject}
              of={one}
              told={announced.find(({ subject }) => subject === one.subject)}
              show={read.setView}
              reload={read.reload}
            />
          ))}
          <Ended ended={status.ended} />
        </>
      }
      side={
        <>
          <Parts status={status} />
          <Colours />
          <HowItWorks lines={HOW} />
        </>
      }
    />
  );
}
