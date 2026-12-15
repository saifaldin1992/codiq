import { TeamInvitationBadge } from "@/components/TeamInvitation";
import { t } from "@/i18n";
import { dateTimeFormat } from "@/lib/locale";

/**
 * Ideas study ل-3: a green dot when the member was seen in the last few minutes, otherwise when
 * he was last seen; nothing for one who never signed in. The team list itself is the owner's and
 * the manager's alone (ق-297), so this needs no gate of its own.
 */
function TeamPresence({
  online,
  lastSeenAt,
}: {
  online?: boolean;
  lastSeenAt?: string | null;
}) {
  if (online) {
    return (
      <p
        data-testid="team-presence-online"
        className="mt-1 flex items-center gap-1.5 text-[11px] font-bold text-codiq-success"
      >
        <span aria-hidden className="h-2 w-2 rounded-full bg-codiq-success" />
        {t("presence.online")}
      </p>
    );
  }
  if (!lastSeenAt) return null;
  return (
    <p data-testid="team-presence-last-seen" className="mt-1 text-[11px] text-codiq-text-muted">
      {t("presence.lastSeen", { when: dateTimeFormat.format(new Date(lastSeenAt)) })}
    </p>
  );
}

/** Under a member's name: the pending invitation when there is one, else his presence. */
export function MemberStatus(member: {
  invitationPending?: boolean;
  online?: boolean;
  lastSeenAt?: string | null;
}) {
  return member.invitationPending ? <TeamInvitationBadge /> : <TeamPresence {...member} />;
}
