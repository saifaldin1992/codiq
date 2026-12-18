/**
 * Ideas study ع-11 — the merchant's own profile: his name and business name, edited in place
 * from the profile drawer, beside his email and phone (read here, changed on «الأمان»).
 */
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../auth/auth.errors.js";
import { normalizeOwnerName } from "../../auth/contact-normalize.js";

const PROFILE = { ownerName: true, businessName: true, email: true, phone: true } as const;

export async function merchantProfile(merchantId: string) {
  const profile = await prisma.merchant.findUnique({ where: { id: merchantId }, select: PROFILE });
  if (!profile) throw new HttpError(404, "RESOURCE_NOT_FOUND", "الحساب غير موجود.");
  return profile;
}

function businessNameOf(value: string) {
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 120)
    // The registration form's code, so with its status (400): one code, one meaning.
    throw new HttpError(400, "INVALID_BUSINESS_NAME", "اسم النشاط من حرفين إلى 120 حرفاً.");
  return name;
}

export async function updateMerchantProfile(
  merchantId: string,
  input: { ownerName?: string; businessName?: string }
) {
  const data = {
    ...(input.ownerName !== undefined && { ownerName: normalizeOwnerName(input.ownerName) }),
    ...(input.businessName !== undefined && { businessName: businessNameOf(input.businessName) }),
  };
  return prisma.merchant.update({ where: { id: merchantId }, data, select: PROFILE });
}
