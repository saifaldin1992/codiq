/**
 * «سجل الحركات»: every act of the platform's owner and team, newest first — what was done, to
 * whom by name, what changed, and who did it (ق-498).
 */
import { ScrollText } from "lucide-react";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { SectionLabel } from "@/components/ui/section-label";
import { t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";
import { arPlatformAudit } from "@/i18n/ar-platform-audit";
import { dayTime } from "@/lib/locale";
import { usePaged } from "@/messaging/usePaged";
import { type AuditEvent, auditDetail, auditSubject } from "./facts";

const KINDS: Record<string, MessageKey> = {
  platform_owner: "audit.owner",
  platform_staff: "audit.staff",
};

function by(event: AuditEvent): string {
  const kind = KINDS[event.actorKind] ? t(KINDS[event.actorKind]) : "";
  if (!event.actorLabel || event.actorLabel === kind || !kind)
    return t("audit.by", { who: event.actorLabel || kind });
  return t("audit.byWith", { who: event.actorLabel, kind });
}

function AuditRow({ event }: { event: AuditEvent }) {
  const detail = auditDetail(event);
  return (
    <li
      className="rounded-2xl border border-codiq-border px-4 py-3"
      data-testid="platform-audit-row"
    >
      <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-codiq-text">
        <span>{arPlatformAudit[event.action]}</span>
        <Badge tone="neutral" size="sm" className="break-words">
          {auditSubject(event)}
        </Badge>
      </p>
      {detail ? <p className="mt-1 text-sm text-codiq-text-secondary">{detail}</p> : null}
      <p className="mt-1 text-xs text-codiq-text-muted">
        {by(event)} · {dayTime(event.createdAt)}
      </p>
    </li>
  );
}

export function AuditTimeline() {
  const list = usePaged<AuditEvent>("/api/platform/audit-events?limit=30", "events");
  return (
    <Card look="xl">
      <SectionLabel icon={ScrollText} className="mb-2">
        {t("audit.title")}
      </SectionLabel>
      <h2 className="mb-1 text-xl font-bold text-codiq-text">{t("audit.heading")}</h2>
      <p className="mb-6 text-sm leading-7 text-codiq-text-muted">{t("audit.note")}</p>
      {list.failure ? <NotRead why={list.failure} onRetry={() => void list.reload()} /> : null}
      {!list.rows && !list.failure ? <LoadingLine /> : null}
      {list.rows?.length === 0 ? (
        <p className="text-sm text-codiq-text-muted">{t("audit.empty")}</p>
      ) : null}
      <ul className="space-y-3" data-testid="platform-audit-list">
        {list.rows?.map((event) => (
          <AuditRow key={event.id} event={event} />
        ))}
      </ul>
      <LoadMoreButton
        cursor={list.nextCursor}
        busy={list.busy}
        onLoad={() => void list.more()}
        testId="platform-audit-more"
      />
    </Card>
  );
}
