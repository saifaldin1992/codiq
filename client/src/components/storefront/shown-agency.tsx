/** ق-538 — the agent's badge, brought only where a brand has one. */
import { lazy, Suspense } from "react";
import type { AgencyBadge as Agency } from "@shared/storefront/brand-agency";

const AgencyBadge = lazy(() => import("./agency-badge"));

export function ShownAgency({ agency }: { agency?: Agency | null }) {
  if (!agency) return null;
  return (
    <Suspense fallback={null}>
      <AgencyBadge {...agency} />
    </Suspense>
  );
}
