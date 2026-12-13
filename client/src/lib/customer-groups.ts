/**
 * Ideas study ت-2 — a store's customer groups: the short list (at most fifty) the directory shows
 * as chips, and the calls that change a group or who is in it.
 */
import { dashboardApi } from "@/lib/dashboard-api";

export type GroupTag = { id: string; name: string };
export type CustomerGroup = GroupTag & { memberCount: number };

const base = (storeSlug: string) =>
  `/api/merchant/stores/${encodeURIComponent(storeSlug)}/customer-groups`;
const send = (method: string, body?: unknown) => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

export async function fetchCustomerGroups(storeSlug: string) {
  const answer = await dashboardApi<{ groups: CustomerGroup[] }>(
    `/api/merchant/stores/${encodeURIComponent(storeSlug)}/customer-groups`
  );
  return answer.groups;
}

export function createGroup(storeSlug: string, name: string) {
  return dashboardApi<{ group: CustomerGroup }>(base(storeSlug), send("POST", { name }));
}

export function renameGroup(storeSlug: string, groupId: string, name: string) {
  const url = `${base(storeSlug)}/${encodeURIComponent(groupId)}`;
  return dashboardApi<{ group: CustomerGroup }>(url, send("PATCH", { name }));
}

export function deleteGroup(storeSlug: string, groupId: string) {
  return dashboardApi<null>(`${base(storeSlug)}/${encodeURIComponent(groupId)}`, send("DELETE"));
}

export function changeMembers(
  storeSlug: string,
  groupId: string,
  change: { add?: string[]; remove?: string[] }
) {
  const url = `${base(storeSlug)}/${encodeURIComponent(groupId)}/members`;
  return dashboardApi<{ group: CustomerGroup }>(url, send("PUT", change));
}
