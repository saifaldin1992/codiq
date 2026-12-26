/**
 * The market shopper's account (sign-in itself is password-auth.ts): the profile, the picture and
 * the delivery addresses. Every read and write is scoped to the signed-in
 * shopper — an address id of someone else answers 404, the same as no address.
 */
import { codeSender } from "../../services/phone-codes/provider.js";
import {
  assertEmailChangeCanStart,
  requestEmailChange,
} from "../../services/email-change.service.js";
import { withDays } from "../../../../shared/storefront/delivery-days.js";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../auth/auth.errors.js";
import { normalizeEmail, normalizeIraqiMobile } from "../../auth/identity.js";
import { governorateLabel, toGovernorateKey } from "../../services/governorates.js";
import {
  deleteMarketImageObjects,
  getStoreLogoBytes,
  putMarketImage,
} from "../../services/product-image-storage.service.js";
import { marketCategoryExists } from "../market-catalog/categories.service.js";
import { listedStoreTenant } from "../market-stores/directory.service.js";
import { sendEmailConfirmation } from "./password-auth.js";
import { phoneOf } from "./shopper-auth.js";
import type { AddressInput, ProfileInput } from "./schema.js";

const MAX_ADDRESSES = 20;

function phoneOrThrow(raw: string): string {
  try {
    return normalizeIraqiMobile(raw);
  } catch {
    throw new HttpError(
      422,
      "INVALID_PHONE",
      "رقم الهاتف غير صحيح — أدخل رقماً عراقياً مثل 07701234567."
    );
  }
}

type ShopperRow = {
  id: string;
  phoneNormalized: string | null;
  fullName: string | null;
  email: string | null;
  emailVerifiedAt: Date | null;
  passwordHash: string | null;
  gender: string | null;
  interests: number[];
  avatarObjectKey: string | null;
  createdAt: Date;
};

export function shopperView(row: ShopperRow) {
  return {
    id: row.id,
    // A short id the shopper can read out to support. Not a secret, not a key.
    publicId: row.id.replace(/-/g, "").slice(0, 8).toUpperCase(),
    phone: phoneOf(row),
    fullName: row.fullName,
    email: row.email,
    // False until the link in the mail is opened; buying waits for it.
    emailVerified: row.emailVerifiedAt !== null,
    codesByPhone: codeSender() !== null, // ق-515: then the number is what buying waits for
    // None for an account the partner app opened (ق-420: deleting it asks for no password).
    hasPassword: row.passwordHash !== null,
    gender: row.gender,
    interests: row.interests,
    avatarUrl: row.avatarObjectKey
      ? `/api/market/me/avatar?v=${encodeURIComponent(row.avatarObjectKey.split("/").pop()?.split(".")[0] ?? "0")}`
      : null,
    memberSince: row.createdAt,
  };
}

// ── profile ──────────────────────────────────────────────────────────────────

export async function updateProfile(shopperId: string, input: ProfileInput) {
  for (const id of input.interests) {
    if (!(await marketCategoryExists(id)))
      throw new HttpError(422, "UNKNOWN_MARKET_CATEGORY", "فئة اهتمام غير موجودة.");
  }
  const current = await prisma.shopper.findUniqueOrThrow({
    where: { id: shopperId },
    select: { email: true, emailVerifiedAt: true, phoneVerifiedAt: true, passwordHash: true },
  });
  const email = input.email ? normalizeEmail(input.email) : null;
  // An account recovers by its confirmed number or by its address: the last of them stays.
  const byNumber = codeSender() !== null && current.phoneVerifiedAt !== null;
  if (!email && current.email && current.passwordHash && !byNumber)
    throw new HttpError(422, "SHOPPER_EMAIL_REQUIRED", "البريد الإلكترونيّ مطلوب لاستعادة حسابك.");
  const changedEmail = email !== current.email;
  if (changedEmail && email) {
    const holder = await prisma.shopper.findFirst({
      where: { email, id: { not: shopperId } },
      select: { id: true },
    });
    if (holder)
      throw new HttpError(409, "SHOPPER_EMAIL_TAKEN", "هذا البريد مسجّل لحساب آخر في السوق.");
  }
  // ق-417: a CONFIRMED address is replaced when its mailbox and the new one both confirm. One he
  // never confirmed — mistyped, perhaps — is replaced at once, and the new one confirms itself.
  const from = changedEmail && email && current.emailVerifiedAt ? current.email : null;
  if (from) await assertEmailChangeCanStart("shopper", shopperId);
  const row = await prisma.$transaction(async (tx) => {
    const updated = await tx.shopper.update({
      where: { id: shopperId },
      data: {
        fullName: input.fullName,
        ...(changedEmail && !from ? { email, emailVerifiedAt: null } : {}),
        gender: input.gender,
        interests: input.interests,
      },
    });
    if (from) await requestEmailChange(tx, { kind: "shopper", id: shopperId, email: from }, email!);
    else if (changedEmail && email) await sendEmailConfirmation(shopperId, tx);
    return updated;
  });
  return { shopper: shopperView(row) };
}

export async function setAvatar(shopperId: string, file: Express.Multer.File | undefined) {
  if (!file) throw new HttpError(422, "INVALID_AVATAR_IMAGE", "اختر صورة PNG أو JPEG أو WebP.");
  const current = await prisma.shopper.findUniqueOrThrow({
    where: { id: shopperId },
    select: { avatarObjectKey: true },
  });
  const stored = await putMarketImage("avatars", file);
  let row;
  try {
    row = await prisma.shopper.update({
      where: { id: shopperId },
      data: {
        avatarObjectKey: stored.objectKey,
        avatarContentType: stored.contentType,
        avatarByteSize: stored.byteSize,
      },
    });
  } catch (error) {
    await deleteMarketImageObjects([stored.objectKey]);
    throw error;
  }
  if (current.avatarObjectKey) await deleteMarketImageObjects([current.avatarObjectKey]);
  return { shopper: shopperView(row) };
}

export async function removeAvatar(shopperId: string) {
  const current = await prisma.shopper.findUniqueOrThrow({
    where: { id: shopperId },
    select: { avatarObjectKey: true },
  });
  if (!current.avatarObjectKey)
    throw new HttpError(404, "RESOURCE_NOT_FOUND", "لا توجد صورة لحذفها.");
  const row = await prisma.shopper.update({
    where: { id: shopperId },
    data: { avatarObjectKey: null, avatarContentType: null, avatarByteSize: null },
  });
  await deleteMarketImageObjects([current.avatarObjectKey]);
  return { shopper: shopperView(row) };
}

export async function avatarBytes(shopperId: string) {
  const row = await prisma.shopper.findUniqueOrThrow({
    where: { id: shopperId },
    select: { avatarObjectKey: true, avatarContentType: true },
  });
  if (!row.avatarObjectKey || !row.avatarContentType)
    throw new HttpError(404, "RESOURCE_NOT_FOUND", "لا توجد صورة.");
  return {
    contentType: row.avatarContentType,
    bytes: await getStoreLogoBytes(row.avatarObjectKey),
  };
}

// ── addresses ────────────────────────────────────────────────────────────────

const ADDRESS_SELECT = {
  id: true,
  label: true,
  recipientName: true,
  phoneNormalized: true,
  altPhoneNormalized: true,
  governorateKey: true,
  districtId: true,
  district: { select: { nameAr: true } },
  addressLine: true,
  latitude: true,
  longitude: true,
  isDefault: true,
  createdAt: true,
} as const;

type AddressRow = {
  id: string;
  label: string;
  recipientName: string;
  phoneNormalized: string;
  altPhoneNormalized: string | null;
  governorateKey: string;
  districtId: number;
  district: { nameAr: string };
  addressLine: string;
  latitude: number | null;
  longitude: number | null;
  isDefault: boolean;
  createdAt: Date;
};

function addressView(row: AddressRow) {
  return {
    id: row.id,
    label: row.label,
    recipientName: row.recipientName,
    phone: row.phoneNormalized,
    altPhone: row.altPhoneNormalized,
    governorate: { key: row.governorateKey, name: governorateLabel(row.governorateKey) },
    district: { id: row.districtId, name: row.district.nameAr },
    addressLine: row.addressLine,
    location:
      row.latitude !== null && row.longitude !== null
        ? { latitude: row.latitude, longitude: row.longitude }
        : null,
    isDefault: row.isDefault,
    createdAt: row.createdAt,
  };
}

/** Bounded: at most MAX_ADDRESSES per shopper. The default first. */
export async function listAddresses(shopperId: string) {
  const rows = await prisma.shopperAddress.findMany({
    where: { shopperId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    take: MAX_ADDRESSES,
    select: ADDRESS_SELECT,
  });
  return { addresses: rows.map(addressView) };
}

async function addressData(input: AddressInput) {
  const governorateKey = toGovernorateKey(input.governorateKey);
  if (!governorateKey) throw new HttpError(422, "UNKNOWN_GOVERNORATE", "المحافظة غير معروفة.");
  const district = await prisma.district.findFirst({
    where: { id: input.districtId, governorateKey, isActive: true },
    select: { id: true },
  });
  if (!district)
    throw new HttpError(
      422,
      "DISTRICT_NOT_IN_GOVERNORATE",
      "المنطقة المختارة ليست ضمن هذه المحافظة."
    );
  const phone = phoneOrThrow(input.phone);
  const altPhone = input.altPhone ? phoneOrThrow(input.altPhone) : null;
  if (altPhone === phone)
    throw new HttpError(
      422,
      "ALT_PHONE_SAME",
      "الرقم البديل هو نفس رقم الهاتف — أدخل رقماً آخر أو اتركه فارغاً."
    );
  return {
    label: input.label,
    recipientName: input.recipientName,
    phoneNormalized: phone,
    altPhoneNormalized: altPhone,
    governorateKey,
    districtId: input.districtId,
    addressLine: input.addressLine,
    latitude: input.latitude,
    longitude: input.longitude,
  };
}

export async function createAddress(
  shopper: { id: string; phoneNormalized: string },
  input: AddressInput
) {
  const count = await prisma.shopperAddress.count({ where: { shopperId: shopper.id } });
  if (count >= MAX_ADDRESSES)
    throw new HttpError(422, "TOO_MANY_ADDRESSES", `لا يمكن حفظ أكثر من ${MAX_ADDRESSES} عنواناً.`);
  const data = await addressData(input);
  // Owner's decision 2026-12-07: an address's phone is saved as typed, not proven.
  const makeDefault = count === 0 || input.isDefault === true;
  const row = await prisma.$transaction(async (tx) => {
    if (makeDefault)
      await tx.shopperAddress.updateMany({
        where: { shopperId: shopper.id, isDefault: true },
        data: { isDefault: false },
      });
    return tx.shopperAddress.create({
      data: { ...data, shopperId: shopper.id, phoneVerifiedAt: null, isDefault: makeDefault },
      select: ADDRESS_SELECT,
    });
  });
  return { address: addressView(row) };
}

export async function updateAddress(
  shopper: { id: string; phoneNormalized: string },
  addressId: string,
  input: AddressInput
) {
  const current = await prisma.shopperAddress.findFirst({
    where: { id: addressId, shopperId: shopper.id },
    select: { id: true },
  });
  if (!current) throw new HttpError(404, "ADDRESS_NOT_FOUND", "العنوان غير موجود.");
  const data = await addressData(input);
  const row = await prisma.$transaction(async (tx) => {
    if (input.isDefault === true)
      await tx.shopperAddress.updateMany({
        where: { shopperId: shopper.id, isDefault: true, id: { not: addressId } },
        data: { isDefault: false },
      });
    return tx.shopperAddress.update({
      where: { id: addressId },
      data: {
        ...data,
        ...(input.isDefault === true ? { isDefault: true } : {}),
      },
      select: ADDRESS_SELECT,
    });
  });
  return { address: addressView(row) };
}

export async function deleteAddress(shopperId: string, addressId: string) {
  const current = await prisma.shopperAddress.findFirst({
    where: { id: addressId, shopperId },
    select: { isDefault: true },
  });
  if (!current) throw new HttpError(404, "ADDRESS_NOT_FOUND", "العنوان غير موجود.");
  await prisma.$transaction(async (tx) => {
    await tx.shopperAddress.delete({ where: { id: addressId } });
    // The default leaves: the oldest remaining address takes its place, so there is always one when
    // there are any.
    if (current.isDefault) {
      const next = await tx.shopperAddress.findFirst({
        where: { shopperId },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });
      if (next)
        await tx.shopperAddress.update({ where: { id: next.id }, data: { isDefault: true } });
    }
  });
  return listAddresses(shopperId);
}

export async function setDefaultAddress(shopperId: string, addressId: string) {
  const current = await prisma.shopperAddress.findFirst({
    where: { id: addressId, shopperId },
    select: { id: true },
  });
  if (!current) throw new HttpError(404, "ADDRESS_NOT_FOUND", "العنوان غير موجود.");
  await prisma.$transaction([
    prisma.shopperAddress.updateMany({
      where: { shopperId, isDefault: true },
      data: { isDefault: false },
    }),
    prisma.shopperAddress.update({ where: { id: addressId }, data: { isDefault: true } }),
  ]);
  return listAddresses(shopperId);
}

/**
 * What delivering this address from this store costs — or that the store does not deliver there.
 */
export async function deliveryQuote(shopperId: string, addressId: string, storeSlug: string) {
  const address = await prisma.shopperAddress.findFirst({
    where: { id: addressId, shopperId },
    select: { governorateKey: true },
  });
  if (!address) throw new HttpError(404, "ADDRESS_NOT_FOUND", "العنوان غير موجود.");
  const store = await listedStoreTenant(storeSlug);
  const rate = await prisma.deliveryRate.findUnique({
    where: { storeId_governorate: { storeId: store.id, governorate: address.governorateKey } },
    select: { amountIqd: true, isEnabled: true, minDays: true, maxDays: true },
  });
  return {
    storeSlug: store.slug,
    governorate: { key: address.governorateKey, name: governorateLabel(address.governorateKey) },
    available: Boolean(rate?.isEnabled),
    amountIqd: rate?.isEnabled ? rate.amountIqd : null,
    ...(rate?.isEnabled ? withDays(rate) : {}), // ج-7
  };
}
