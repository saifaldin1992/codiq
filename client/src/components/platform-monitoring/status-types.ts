/** ق-529 — «الحالة والأعطال» as the server answers it. */
import type { FaultAbout, LightColour, PlatformLight } from "@/lib/platform-light";

export type HitStore = { name: string; slug: string; status: string; times: number };

export type OpenCase = FaultAbout & {
  subject: string;
  colour: Exclude<LightColour, "green">;
  since: string | null;
  times: number | null;
  storeCount: number;
  /** The most touched of them. */
  stores: HitStore[];
  place: string | null;
  requestId: string | null;
};

export type EndedCase = FaultAbout & {
  id: string;
  times: number | null;
  storeCount: number;
  openedAt: string;
  closedAt: string;
};

export type Announced = { subject: string; id: string; title: string; startedAt: string };

export type StatusView = PlatformLight & {
  cases: OpenCase[];
  announced: Announced[];
  ended: EndedCase[];
  lastCopyAt: string | null;
};
