/** ق-515 — the code step, whose code comes only when a checkout is told to ask for it. */
import { Suspense } from "react";
import { lazyScreen } from "@/lib/lazy-page";
import type { StepProps } from "./PhoneCodeStep";

const Step = lazyScreen(() => import("./StorePhoneCode"), "StorePhoneCode");

export const NEEDS_CODE = "PHONE_CODE_REQUIRED";

export const StoreCodeStep = (props: StepProps & { slug: string }) => (
  <Suspense fallback={null}>
    <Step {...props} />
  </Suspense>
);
