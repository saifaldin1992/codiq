/** The team screen's store roles (ideas study ع-3): the role menu on a row, and the roles panel. */
import type { PermissionOverride } from "@/components/TeamShared";
export { MemberRoleSelect } from "./member-role-select";
export { StoreRolesManager } from "./roles-manager";

/** One member of the store's team as the team API answers him. */
export type TeamMembership = {
  id: string;
  roleCode: "store_manager" | "store_staff";
  isActive: boolean;
  invitationPending?: boolean;
  permissionVersion: number;
  staff: { id: string; email: string; displayName: string; isActive: boolean };
  overrides: PermissionOverride[];
  permissions: string[];
  /** Ideas study ع-3: the store's own role, when he holds one. */
  customRole?: { id: string; name: string } | null;
  /** Ideas study ل-3: a live session seen in the last five minutes, and when he was last seen. */
  online?: boolean;
  lastSeenAt?: string | null;
};
