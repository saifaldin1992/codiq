/** ق-529 — one open fault: what it is, since when, where, whom it touched, and what may be done. */
import { Badge } from "@/components/ui/badge";
import { hasWords, t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";
import { clock, dayTime, num } from "@/lib/locale";
import { faultWord } from "./fault-word";
import { Announce, TellOver } from "./announce";
import { HitStores } from "./hit-stores";
import { Figure, Part } from "./pieces";
import type { Announced, OpenCase, StatusView } from "./status-types";

const DAY_MS = 24 * 60 * 60 * 1000;
/** The hour alone while it is the last day's. */
const startedAt = (at: string) =>
  Date.now() - new Date(at).valueOf() < DAY_MS ? clock(at) : dayTime(at);

const Code = ({ children }: { children: string }) => (
  <bdi dir="ltr" className="break-all font-mono">
    {children}
  </bdi>
);

/** What the programmer needs to find it in the log. */
function ForProgrammer({ place, requestId }: Pick<OpenCase, "place" | "requestId">) {
  if (!place) return null;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-bold text-codiq-accent">
        {t("monitor.programmer")}
      </summary>
      <p className="mt-2 rounded-2xl bg-codiq-surface-sunken p-3 text-xs leading-6">
        <Code>{place}</Code>
        {requestId ? (
          <span className="block">
            {t("monitor.requestId")}: <Code>{requestId}</Code>
          </span>
        ) : null}
      </p>
    </details>
  );
}

export function FaultCard(props: {
  of: OpenCase;
  told: Announced | undefined;
  show: (status: StatusView) => void;
  reload: () => Promise<unknown>;
}) {
  const { of } = props;
  const who = `${faultWord(of)}.who` as MessageKey;
  return (
    <Part
      title={t(faultWord(of))}
      testId="open-fault"
      aside={
        of.since ? (
          <Badge tone={of.colour === "red" ? "danger" : "warning"}>
            {t("monitor.since", { at: startedAt(of.since) })}
          </Badge>
        ) : null
      }
    >
      <div className="space-y-3">
        <p className="text-sm leading-6 text-codiq-text-secondary">
          {hasWords(who) ? t(who) : null}
        </p>
        <div className="grid grid-cols-2 gap-2">
          {of.storeCount ? (
            <Figure value={num(of.storeCount)} label={t("monitor.storesHit")} />
          ) : null}
          {of.times ? <Figure value={num(of.times)} label={t("monitor.timesHit")} /> : null}
          <Figure
            wide
            value={<span className="text-base">{t(`monitor.part.${of.part}` as MessageKey)}</span>}
            label={t("monitor.place")}
          />
        </div>
        <HitStores of={of} reload={props.reload} />
        <ForProgrammer {...of} />
        {props.told ? (
          <TellOver announced={props.told} show={props.show} />
        ) : (
          <Announce of={of} show={props.show} />
        )}
      </div>
    </Part>
  );
}
