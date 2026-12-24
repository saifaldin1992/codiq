/**
 * ق-496 — the merchants something of the platform's reaches: every active, approved merchant, or
 * those on a plan and/or with a store in a governorate. The count shown before an act and the
 * act's own delivery are this one SQL.
 */
import { Prisma } from "@prisma/client";
import { HttpError } from "../auth/auth.errors.js";
import { prisma } from "../db/prisma.js";
import { GOVERNORATE_KEYS } from "./governorates.js";

export type Audience = { plan?: string; governorate?: string };

export async function assertAudience({ plan, governorate }: Audience) {
  if (governorate && !GOVERNORATE_KEYS.includes(governorate))
    throw new HttpError(422, "UNKNOWN_GOVERNORATE", "المحافظة غير معروفة.");
  if (plan && !(await prisma.plan.findUnique({ where: { code: plan }, select: { id: true } })))
    throw new HttpError(422, "UNKNOWN_PLAN", "الباقة غير موجودة.");
}

/** Every active, approved merchant in the segment — the same SQL counts and delivers. */
export function audienceSql({ plan, governorate }: Audience) {
  return Prisma.sql`
    SELECT m.id FROM merchants m
    WHERE m.is_active AND m.approval_status = 'approved'
      ${
        plan
          ? Prisma.sql`AND EXISTS (SELECT 1 FROM merchant_subscriptions s
          JOIN plans p ON p.id = s.plan_id
          WHERE s.merchant_id = m.id AND s.status = 'active' AND p.code = ${plan})`
          : Prisma.empty
      }
      ${
        governorate
          ? Prisma.sql`AND EXISTS (SELECT 1 FROM stores st
          WHERE st.merchant_id = m.id AND st.governorate_key = ${governorate})`
          : Prisma.empty
      }`;
}

/** How many merchants an act reaches, for the question asked before it. */
export async function merchantReach(audience: Audience) {
  await assertAudience(audience);
  const [row] = await prisma.$queryRaw<{ merchants: bigint }[]>`
    SELECT count(*) AS merchants FROM (${audienceSql(audience)}) a`;
  return { merchants: Number(row.merchants) };
}
