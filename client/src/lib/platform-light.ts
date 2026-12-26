/** ق-529 — the platform's light as the server gives it, and what it is about. */
import { usePanelRead } from "@/hooks/usePanelRead";
import { useWhileSeen } from "@/lib/while-seen";

export type LightColour = "green" | "yellow" | "red";

/** `kind` is «fault», or the health watch's own name for it; `step` is what a red one stops. */
export type FaultAbout = { kind: string; part: string | null; step?: string | null };

export type PlatformLight = {
  colour: LightColour;
  about: (FaultAbout & { storeCount: number }) | null;
  /** A watcher that went quiet. */
  late: "watch" | "jobs" | null;
  checkedAt: string | null;
};

/** As often as the watch from outside looks. */
const EVERY_MS = 5 * 60_000;

export function usePlatformLight() {
  const { view, reload } = usePanelRead<PlatformLight>("/api/platform/monitoring/light", "light");
  useWhileSeen(EVERY_MS, reload);
  return view;
}
