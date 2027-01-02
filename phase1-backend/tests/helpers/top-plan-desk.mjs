/** ق-558: a merchant on «باقة 85», which opens the links to other programs, at his dashboard. */
import { merchantDesk } from "./browser-session.mjs";
import { putOnPlan } from "./plan-change.js";
import { registerMerchantDirect } from "./register-merchant.js";

export const topPlanDesk = (prisma, base, runId) =>
  merchantDesk(prisma, registerMerchantDirect, base, runId, (store) =>
    putOnPlan(prisma, store.id, "pro")
  );
