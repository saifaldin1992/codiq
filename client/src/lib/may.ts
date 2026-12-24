/**
 * ق-493 — what the person at this screen may do in the store. A store's employee sees no button
 * for an act he does not hold; the server refuses it either way. With nothing said — the merchant's
 * own dashboard — he holds everything.
 */
import { createContext, useContext } from "react";
import type { StorePermissionCode } from "@/config/store-permission-codes";

type Employee = { permissions: readonly string[]; membership: { id: string } };
const Session = createContext<Employee | null>(null);

/** Wraps an employee's dashboard with the session he opened it with. */
export const EmployeeSession = Session.Provider;

/** `may("orders.update")`: whether to show the button of that act. */
export function useMay() {
  const employee = useContext(Session);
  return (code: StorePermissionCode) => !employee || employee.permissions.includes(code);
}

/**
 * An employee who runs the team hands out only what he holds, acts on nobody who holds more, and
 * does not change his own role.
 */
export function useDelegation() {
  const employee = useContext(Session);
  const mayGrant = (codes: readonly string[]) =>
    !employee || codes.every((code) => employee.permissions.includes(code));
  return {
    mayGrant,
    mayActOn: (member: { permissions: readonly string[] }) => mayGrant(member.permissions),
    isMe: (member: { id: string }) => employee?.membership.id === member.id,
  };
}

/** A page of this store, in the dashboard this person is in; the two name some pages apart. */
export function useStorePage(storeSlug: string) {
  const employee = useContext(Session) !== null;
  return (merchants: string, employees = merchants) =>
    `/${employee ? "staff" : "merchant"}/stores/${encodeURIComponent(storeSlug)}/dashboard/` +
    (employee ? employees : merchants);
}

/** Whether an employee's dashboard is open, for what only the store's owner can act on. */
export const useIsEmployee = () => useContext(Session) !== null;
