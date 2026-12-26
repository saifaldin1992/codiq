/** ق-529 — the light at the head of the owner's home: its code comes after the page itself. */
import { Suspense } from "react";
import { HomeLight } from "@/dashboard/platform-panels";
import { LightPlace } from "./light-place";

export const LightAtHome = (props: { navigate: (path: string) => void }) => (
  <Suspense fallback={<LightPlace />}>
    <HomeLight {...props} />
  </Suspense>
);
