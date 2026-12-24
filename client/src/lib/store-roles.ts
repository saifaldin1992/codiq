/**
 * Ideas study ع-3 — the roles a store names itself: the short list (at most twenty) the team
 * screen offers next to «مدير متجر» and «موظف متجر», and the calls that change one or hand
 * one to a member.
 */
import { useCallback, useEffect, useState } from "react";
import { dashboardApi, failureText } from "@/lib/dashboard-api";

export type StoreRole = { id: string; name: string; permissions: string[]; memberCount: number };
export type RoleDraft = { name: string; permissions: string[] };

const base = (storeSlug: string) =>
  `/api/merchant/stores/${encodeURIComponent(storeSlug)}/staff-roles`;
const send = (method: string, body?: unknown) => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

export function saveRole(storeSlug: string, draft: RoleDraft, roleId?: string) {
  return roleId
    ? dashboardApi(`${base(storeSlug)}/${encodeURIComponent(roleId)}`, send("PATCH", draft))
    : dashboardApi(base(storeSlug), send("POST", draft));
}

export function deleteRole(storeSlug: string, roleId: string) {
  return dashboardApi<null>(`${base(storeSlug)}/${encodeURIComponent(roleId)}`, send("DELETE"));
}

/** Hands `roleId` to the member, or takes his store role back with null. */
export function assignRole(storeSlug: string, membershipId: string, roleId: string | null) {
  const team = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/team`;
  return dashboardApi(
    `${team}/${encodeURIComponent(membershipId)}/custom-role`,
    send("PUT", { roleId })
  );
}

/** The store's roles, empty until they arrive; `failure` if they did not. */
export function useStoreRoles(storeSlug: string | undefined) {
  const [roles, setRoles] = useState<StoreRole[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const reload = useCallback(async () => {
    if (!storeSlug) return;
    try {
      setRoles((await dashboardApi<{ roles: StoreRole[] }>(base(storeSlug))).roles);
      setFailure(null);
    } catch (error) {
      setFailure(failureText(error));
    }
  }, [storeSlug]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { roles, failure, reload };
}
