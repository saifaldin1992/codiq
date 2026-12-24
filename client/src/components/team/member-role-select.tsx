/**
 * The role menu on a team member's row: the two built-in roles, then the store's own (ع-3).
 * Picking a store role hands it over; picking «موظف متجر» back takes it away; «مدير متجر»
 * changes the built-in role, which drops a store role on the server.
 */
import { t } from "@/i18n";
import { dashboardApi } from "@/lib/dashboard-api";
import { useDelegation } from "@/lib/may";
import { assignRole, type StoreRole } from "@/lib/store-roles";
import { SelectField } from "@/components/ui/field";
import { PERMISSION_LABELS } from "@/config/store-permission-labels";

type Member = {
  id: string;
  roleCode: string;
  staff: { displayName: string };
  customRole?: { id: string; name: string } | null;
};

export function MemberRoleSelect({
  storeSlug,
  member,
  roles,
  builtIn,
  busy,
  run,
}: {
  storeSlug: string;
  member: Member;
  roles: StoreRole[];
  builtIn: Record<"store_staff" | "store_manager", string>;
  busy: boolean;
  run: (action: () => Promise<void>, notice: string) => Promise<void>;
}) {
  const { mayGrant } = useDelegation();
  const offered = roles.filter((role) => mayGrant(role.permissions));
  const value = member.customRole ? `custom:${member.customRole.id}` : member.roleCode;
  const change = async (next: string) => {
    if (next.startsWith("custom:")) await assignRole(storeSlug, member.id, next.slice(7));
    else if (member.customRole && next === "store_staff")
      await assignRole(storeSlug, member.id, null);
    else
      await dashboardApi(
        `/api/merchant/stores/${encodeURIComponent(storeSlug)}/team/${member.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ roleCode: next }),
        }
      );
  };
  return (
    <SelectField
      aria-label={t("fieldName.memberRole", { name: member.staff.displayName })}
      data-testid="team-role-select"
      fieldSize="sm"
      className="w-auto font-semibold"
      value={value}
      disabled={busy}
      onChange={(event) => void run(() => change(event.target.value), t("team.roles.assigned"))}
    >
      <optgroup label={t("team.roles.builtIn")}>
        <option value="store_staff">{builtIn.store_staff}</option>
        {mayGrant(Object.keys(PERMISSION_LABELS)) ? (
          <option value="store_manager">{builtIn.store_manager}</option>
        ) : null}
      </optgroup>
      {offered.length ? (
        <optgroup label={t("team.roles.custom")}>
          {offered.map((role) => (
            <option key={role.id} value={`custom:${role.id}`}>
              {role.name}
            </option>
          ))}
        </optgroup>
      ) : null}
    </SelectField>
  );
}
