/** What is done to a team member from his row: his role, stopping him, removing him, his extras. */
import { UserMinus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { teamApi } from "@/components/TeamShared";
import { STAFF_ROLE_LABELS } from "@/config/staff-navigation";
import { t } from "@/i18n";
import { useDelegation } from "@/lib/may";
import type { StoreRole } from "@/lib/store-roles";
import type { TeamMembership } from "./index";
import { MemberRoleSelect } from "./member-role-select";

type Props = {
  storeSlug: string;
  member: TeamMembership;
  roles: StoreRole[];
  busy: boolean;
  run: (action: () => Promise<void>, notice: string) => Promise<void>;
  expanded: boolean;
  onExpand: () => void;
  onRemove: () => void;
};

export function MemberActions(props: Props) {
  const { storeSlug, member, roles, busy, run, expanded } = props;
  const myself = useDelegation().isMe(member);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {myself ? null : (
        <MemberRoleSelect
          {...{ storeSlug, member, roles, busy, run }}
          builtIn={STAFF_ROLE_LABELS}
        />
      )}
      <StopButton {...{ storeSlug, member, busy, run }} />
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        data-testid="team-remove"
        className="border-codiq-danger-border text-codiq-danger-hover hover:bg-codiq-danger-soft"
        onClick={props.onRemove}
      >
        <UserMinus className="ml-1 h-3.5 w-3.5" />
        {t("team.member.remove")}
      </Button>
      {myself ? null : (
        <Button
          size="sm"
          variant="ghost"
          className="text-codiq-text-secondary"
          onClick={props.onExpand}
        >
          {t(expanded ? "team.member.hideCodes" : "team.member.codes")}
        </Button>
      )}
    </div>
  );
}

function StopButton({
  storeSlug,
  member,
  busy,
  run,
}: Pick<Props, "storeSlug" | "member" | "busy" | "run">) {
  const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/team/${member.id}`;
  const body = JSON.stringify({ isActive: !member.isActive });
  return (
    <Button
      size="sm"
      variant={member.isActive ? "outline" : "default"}
      disabled={busy || member.invitationPending}
      data-testid="team-active-toggle"
      className={
        member.isActive
          ? "border-codiq-danger-border text-codiq-danger hover:bg-codiq-danger-soft"
          : "bg-codiq-success text-codiq-on-fill hover:bg-codiq-success-hover"
      }
      onClick={() =>
        void run(
          async () => void (await teamApi(url, { method: "PATCH", body })),
          t(member.isActive ? "team.member.stopped" : "team.member.started")
        )
      }
    >
      {t(member.isActive ? "team.member.stop" : "team.member.start")}
    </Button>
  );
}
