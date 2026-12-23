/**
 * One line of «سجل النشاط» (PG-2): what was done to which item, by whom, when — and ع-4, what the
 * event itself carries (the owner's note, the reason, a SKU or a code before and after). Every
 * value is the snapshot the event holds, never a live join (see ActivityLog) — but a customer's
 * name, which is the one he has now (ق-433).
 */
import {
  BadgeCheck,
  BadgeX,
  RotateCcw,
  Trash2,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { t } from "@/i18n";
import { ar, type MessageKey } from "@/i18n/ar";
import { Button } from "@/components/ui/button";
import { numberFormat } from "@/lib/locale";

export interface AuditEvent {
  id: string;
  entityType: string;
  entityId: string;
  entityLabel: string;
  entitySecondary: string | null;
  action: string;
  actorKind: string;
  actorLabel: string;
  /// MD-6: the owner's note and, ع-4, the reason or the before/after an event carries.
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

type Style = { icon: LucideIcon; tint: string; ring: string };
const DANGER: Style = {
  icon: Trash2,
  tint: "bg-codiq-danger-soft text-codiq-danger-on-soft",
  ring: "bg-codiq-danger-border",
};
const GOOD: Style = {
  icon: RotateCcw,
  tint: "bg-codiq-success-soft text-codiq-success",
  ring: "bg-codiq-success-border",
};
const QUIET: Style = {
  icon: Trash2,
  tint: "bg-codiq-neutral-soft text-codiq-text-muted",
  ring: "bg-codiq-border-strong",
};
const WARN: Style = {
  icon: TriangleAlert,
  tint: "bg-codiq-warning-soft text-codiq-warning",
  ring: "bg-codiq-warning-border",
};
const ACTION_STYLE: Record<string, Style> = {
  soft_deleted: DANGER,
  restored: GOOD,
  purged: QUIET,
  purge_blocked: WARN,
  "verification.granted": {
    icon: BadgeCheck,
    tint: "bg-codiq-accent-soft text-codiq-accent-hover",
    ring: "bg-codiq-accent-tint",
  },
  "verification.revoked": { ...WARN, icon: BadgeX },
};

/** The word for a code, or the code itself when the catalogue has no word for it yet. */
function word(prefix: "activity.action" | "activity.entity" | "activity.actor", code: string) {
  const key = `${prefix}.${code}`;
  return key in ar ? t(key as MessageKey) : code;
}

const text = (value: unknown) => (typeof value === "string" && value ? value : null);

/** ق-433: a setting's value as a person says it; none of his own means the platform's holds. */
function settingWord(value: unknown): string {
  if (typeof value === "boolean") return t(value ? "activity.on" : "activity.off");
  if (typeof value === "number") return numberFormat.format(value);
  return text(value) ?? t("activity.unset");
}

/** ع-4: the lines an event's own metadata earns — each only when it says something. */
function eventDetails(event: AuditEvent): string[] {
  const meta = event.metadata ?? {};
  const lines: string[] = [];
  const note = text(meta.note);
  if (note) lines.push(note);
  const reason = text(meta.reason);
  if (reason === "revived_with_product") lines.push(t("activity.revived"));
  // A purge block's reason is the database's, not a person's: the action already says it.
  else if (reason && event.action !== "purge_blocked") lines.push(t("activity.reason", { reason }));
  const [sku, previousSku] = [text(meta.sku), text(meta.previousSku)];
  if (sku && previousSku && sku !== previousSku)
    lines.push(t("activity.skuChanged", { from: previousSku, to: sku }));
  const [code, previousCode] = [text(meta.code), text(meta.previousCode)];
  if (code && previousCode && code !== previousCode)
    lines.push(t("activity.codeChanged", { from: previousCode, to: code }));
  if (event.action === "setting.changed")
    lines.push(
      t("activity.setting", { from: settingWord(meta.before), to: settingWord(meta.after) })
    );
  return lines;
}

export function ActivityEntry(props: {
  event: AuditEvent;
  last: boolean;
  when: string;
  onFocus?: (event: AuditEvent) => void;
}) {
  const { event, last, onFocus } = props;
  const style = ACTION_STYLE[event.action] ?? QUIET;
  const Icon = style.icon;
  const details = eventDetails(event);
  return (
    <li data-testid="activity-entry" className="relative flex gap-3 pb-5">
      {last ? null : (
        <span aria-hidden className={`absolute right-[19px] top-10 bottom-0 w-px ${style.ring}`} />
      )}
      <span
        className={`relative z-10 grid h-10 w-10 shrink-0 place-items-center rounded-full ${style.tint}`}
      >
        <Icon className="h-4 w-4" strokeWidth={1.8} />
      </span>
      <div className="min-w-0 flex-1 pt-1.5">
        <p className="text-sm leading-7 text-codiq-text">
          <span className="font-bold">{word("activity.action", event.action)}</span>{" "}
          {word("activity.entity", event.entityType)}{" "}
          {onFocus ? (
            <Button
              variant="text"
              type="button"
              data-testid="activity-entity-link"
              title={t("activity.itemOnly")}
              className="underline-offset-2"
              onClick={() => onFocus(event)}
            >
              «{event.entityLabel}»
            </Button>
          ) : (
            <span>«{event.entityLabel}»</span>
          )}
          {event.entitySecondary ? (
            <span className="mr-1.5 text-xs text-codiq-text-muted" dir="ltr">
              {event.entitySecondary}
            </span>
          ) : null}
        </p>
        {details.map((line) => (
          <p
            key={line}
            data-testid="activity-detail"
            className="mt-1 rounded-xl bg-codiq-canvas px-3 py-2 text-[13px] leading-6 text-codiq-text-secondary"
          >
            {line}
          </p>
        ))}
        <p className="mt-0.5 text-xs text-codiq-text-muted">
          {event.actorLabel} ({word("activity.actor", event.actorKind)}) ·{" "}
          <time dateTime={event.createdAt}>{props.when}</time>
        </p>
      </div>
    </li>
  );
}
