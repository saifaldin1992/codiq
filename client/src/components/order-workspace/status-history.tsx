/**
 * The order's status history, one line per move. Split out of detail.tsx, which is over the size
 * limit. ق-365: a return's line also says why it came back, in the words of the reasons list.
 */
import { ClipboardList } from "lucide-react";
import { arOrderReturns as words } from "@/i18n/ar-order-returns";
import { formatDate, labelForActor, statuses, type OrderEvent } from "./shared";

const DOT =
  "relative z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full " +
  "bg-codiq-accent-soft text-codiq-accent";
const LINE = "absolute right-[13px] top-7 h-[calc(100%-16px)] w-px bg-codiq-border-strong";

const reasonWords = (code: string) =>
  (words.reasons as Record<string, string>)[code] ?? words.reasons.other;

export function StatusHistory({ events }: { events: OrderEvent[] }) {
  return (
    <section className="rounded-[24px] bg-codiq-surface p-5 shadow-sm sm:p-6">
      <h3 className="text-base font-bold text-codiq-text">{words.historyTitle}</h3>
      <div className="mt-5 space-y-0">
        {events.map((event, index) => (
          <div
            key={event.id}
            data-testid="status-event"
            className="relative flex gap-3 pb-5 last:pb-0"
          >
            <div className={DOT}>
              <ClipboardList className="h-3.5 w-3.5" />
            </div>
            {index < events.length - 1 ? (
              <div className={LINE} />
            ) : null}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-codiq-text-secondary">
                  {event.fromStatus ? `${statuses[event.fromStatus].label} ← ` : ""}
                  {statuses[event.toStatus].label}
                </span>
                <span className="text-[11px] text-codiq-text-muted">
                  {labelForActor(event.actorKind)} · {formatDate(event.createdAt)}
                </span>
              </div>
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
            </div>
          </div>
        ))}
        {!events.length ? (
          <p className="text-sm text-codiq-text-muted">{words.historyEmpty}</p>
        ) : null}
      </div>
    </section>
  );
}
