/**
 * ق-498 — what the person at a platform screen may do. A member of the platform's team sees no
 * button for an act his permissions, or the owner's alone, keep from him; the server refuses it
 * either way. With nothing said — the owner's own dashboard — he holds everything.
 */
import { createContext, useContext } from "react";
import type { PlatformPermissionCode } from "@/config/platform-permission-labels";

const Member = createContext<readonly string[] | null>(null);

/** Wraps a member's dashboard with the permissions he opened it with. */
export const PlatformMember = Member.Provider;

/** `may("plans.manage")`; `may("owner")` is what no permission hands out. */
export function usePlatformMay() {
  const held = useContext(Member);
  return (code: PlatformPermissionCode | "owner") => !held || held.includes(code);
}
