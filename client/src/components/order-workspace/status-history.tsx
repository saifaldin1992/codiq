/**
 * The order's record, one line per move. Split out of detail.tsx, which is over the size limit.
 * ق-365: a return's line also says why it came back, in the words of the reasons list. ق-473: what
 * the customer said when asked stands among the moves, in its time.
 */
import { ClipboardList, PhoneCall } from "lucide-react";
import type { ReactNode } from "react";
import { t } from "@/i18n";
import { arOrderReturns as words } from "@/i18n/ar-order-returns";
import type { ContactEntry } from "./contact";
import { formatDate, labelForActor, statusWords, type OrderEvent } from "./shared";
import { Card } from "@/components/ui/card";

const DOT =
  "relative z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full " +
  "bg-codiq-accent-soft text-codiq-accent-on-soft";
const LINE = "absolute right-[13px] top-7 h-[calc(100%-16px)] w-px bg-codiq-border-strong";

const reasonWords = (code: string) =>
  (words.reasons as Record<string, string>)[code] ?? words.reasons.other;

type Entry = { id: string; at: string; by: string; title: string; move?: OrderEvent };

const moveEntry = (event: OrderEvent, fulfilment?: string): Entry => ({
  id: event.id,
  at: event.createdAt,
  by: event.actorKind,
  title:
    (event.fromStatus ? `${statusWords(event.fromStatus, fulfilment)} ← ` : "") +
    statusWords(event.toStatus, fulfilment),
  move: event,
});
const contactEntry = (entry: ContactEntry): Entry => ({
  id: entry.id,
  at: entry.createdAt,
  by: entry.actorKind,
  title: t(`orderContact.mark.${entry.mark}`),
});

type Props = { events: OrderEvent[]; marks?: ContactEntry[]; fulfilment?: string };

export function StatusHistory({ events, marks = [], fulfilment }: Props) {
  const moves = events.map((event) => moveEntry(event, fulfilment));
  const entries = [...moves, ...marks.map(contactEntry)].sort(
    (a, b) => Date.parse(a.at) - Date.parse(b.at)
  );
  return (
    <Card as="section" look="lg soft">
      <h3 className="text-base font-bold text-codiq-text">{words.historyTitle}</h3>
      <div className="mt-5 space-y-0">
        {entries.map((entry, index) => (
          <HistoryLine key={entry.id} entry={entry} last={index === entries.length - 1}>
            {entry.move ? <MoveWords event={entry.move} /> : null}
          </HistoryLine>
        ))}
        {!entries.length ? (
          <p className="text-sm text-codiq-text-muted">{words.historyEmpty}</p>
        ) : null}
      </div>
    </Card>
  );
}

function HistoryLine(props: { entry: Entry; last: boolean; children: ReactNode }) {
  const { entry, last, children } = props;
  const Icon = entry.move ? ClipboardList : PhoneCall;
  return (
    <div
      data-testid={entry.move ? "status-event" : "contact-event"}
      className="relative flex gap-3 pb-5 last:pb-0"
    >
      <div className={DOT}>
        <Icon className="h-3.5 w-3.5" />
      </div>
      {last ? null : <div className={LINE} />}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-codiq-text-secondary">{entry.title}</span>
          <span className="text-[11px] text-codiq-text-muted">
            {labelForActor(entry.by)} · {formatDate(entry.at)}
          </span>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Why it came back, and the note written with the move. */
function MoveWords({ event }: { event: OrderEvent }) {
  return (
    <>
      {event.reasonCode ? (
        <p
          data-testid="status-event-reason"
          className="mt-1 text-sm font-bold leading-6 text-codiq-text-secondary"
        >
          {words.historyReason.replace("{reason}", reasonWords(event.reasonCode))}
        </p>
      ) : null}
      {event.note ? (
        <p className="mt-1 text-sm leading-6 text-codiq-text-muted">{event.note}</p>
      ) : null}
    </>
  );
}
