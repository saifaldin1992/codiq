/**
 * Storefront — addresses. Split verbatim from storefront.service.ts (review batch 2, ت-٣);
 * storefront.service.ts re-exports what it always exported.
 */
import { Prisma } from "@prisma/client";
import { withDays } from "../../../../shared/storefront/delivery-days.js";
import { prisma } from "../../db/prisma.js";
import { normalizePhone } from "../../auth/identity.js";
import { HttpError } from "../../auth/auth.errors.js";
import { GOVERNORATE_KEYS, governorateLabel, toGovernorateKey } from "../governorates.js";
import { optionalText, requiredText, type CheckoutInput } from "./shared.js";
import { whoCollects } from "./pickup.js";
import { cartIsAllDigital } from "../digital-delivery.js";

const LANDMARK_LENGTH = 200;
const landmarkOf = (value: unknown) => optionalText(value, "landmark", LANDMARK_LENGTH); // ق-470

/** The most addresses one customer keeps in one store's book. */
const MAX_SAVED_ADDRESSES = 20;

export async function listAddresses(storeId: string, customerId: string) {
  return prisma.customerAddress.findMany({
    where: { storeId, customerId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      recipientName: true,
      fullAddress: true,
      city: true,
      governorate: true,
      phoneContactNormalized: true,
      landmark: true,
      isDefault: true,
      createdAt: true,
    },
  });
}

export async function createAddress(
  storeId: string,
  customerId: string,
  body: Record<string, unknown>
) {
  const recipientName = requiredText(body.recipientName, "recipientName", 240);
  const fullAddress = requiredText(body.fullAddress, "fullAddress", 1000);
  const city = requiredText(body.city, "city", 120);
  const governorate = requiredText(body.governorate, "governorate", 120);
  const phoneContactNormalized = normalizePhone(body.phoneContact);
  const landmark = landmarkOf(body.landmark);
  const isDefault = body.isDefault === true;
  return prisma.$transaction(async (tx) => {
    const hasAddress = await tx.customerAddress.count({ where: { storeId, customerId } });
    // A book, not a log: the same ceiling the market's address book keeps.
    if (hasAddress >= MAX_SAVED_ADDRESSES)
      throw new HttpError(
        422,
        "ADDRESS_BOOK_FULL",
        `لديك ${MAX_SAVED_ADDRESSES} عنواناً محفوظاً — احذف واحداً قبل إضافة آخر.`
      );
    if (isDefault)
      await tx.customerAddress.updateMany({
        where: { storeId, customerId, isDefault: true },
        data: { isDefault: false },
      });
    return tx.customerAddress.create({
      data: {
        storeId,
        customerId,
        recipientName,
        fullAddress,
        city,
        governorate,
        phoneContactNormalized,
        landmark,
        isDefault: isDefault || hasAddress === 0,
      },
    });
  });
}

export async function updateAddress(
  storeId: string,
  customerId: string,
  addressId: string,
  body: Record<string, unknown>
) {
  const existing = await prisma.customerAddress.findFirst({
    where: { id: addressId, storeId, customerId },
  });
  if (!existing) throw new HttpError(404, "RESOURCE_NOT_FOUND", "العنوان غير موجود.");
  const data: Record<string, unknown> = {};
  if (body.recipientName !== undefined)
    data.recipientName = requiredText(body.recipientName, "recipientName", 240);
  if (body.fullAddress !== undefined)
    data.fullAddress = requiredText(body.fullAddress, "fullAddress", 1000);
  if (body.city !== undefined) data.city = requiredText(body.city, "city", 120);
  if (body.governorate !== undefined)
    data.governorate = requiredText(body.governorate, "governorate", 120);
  if (body.phoneContact !== undefined)
    data.phoneContactNormalized = normalizePhone(body.phoneContact);
  if (body.landmark !== undefined) data.landmark = landmarkOf(body.landmark);
  if (body.isDefault === true) {
    return prisma.$transaction(async (tx) => {
      await tx.customerAddress.updateMany({
        where: { storeId, customerId, isDefault: true },
        data: { isDefault: false },
      });
      return tx.customerAddress.update({
        where: { id: existing.id },
        data: { ...data, isDefault: true },
      });
    });
  }
  return prisma.customerAddress.update({ where: { id: existing.id }, data });
}

export async function deleteAddress(storeId: string, customerId: string, addressId: string) {
  const existing = await prisma.customerAddress.findFirst({
    where: { id: addressId, storeId, customerId },
  });
  if (!existing) throw new HttpError(404, "RESOURCE_NOT_FOUND", "العنوان غير موجود.");
  await prisma.customerAddress.delete({ where: { id: existing.id } });
}

/**
 * ق-318 — who an order that goes nowhere is for: the buyer's name and phone on file, no place.
 * The order's address columns stay empty; the codes and content reach him on the order itself.
 */
async function buyerContact(tx: Prisma.TransactionClient, storeId: string, customerId: string) {
  const customer = await tx.customer.findFirst({
    where: { id: customerId, storeId },
    select: { fullName: true, phoneNormalized: true },
  });
  return {
    recipientName: customer?.fullName ?? "",
    phoneContactNormalized: customer?.phoneNormalized ?? null,
    governorate: null,
    fullAddress: null,
    city: null,
    landmark: null,
  };
}

export async function addressForCheckout(
  tx: Prisma.TransactionClient,
  storeId: string,
  customerId: string,
  input: CheckoutInput
) {
  if (typeof input.addressId === "string") {
    const address = await tx.customerAddress.findFirst({
      where: { id: input.addressId, storeId, customerId },
    });
    if (!address) throw new HttpError(404, "RESOURCE_NOT_FOUND", "العنوان غير موجود.");
    return address;
  }
  if (!input.address || typeof input.address !== "object")
    throw new HttpError(400, "INVALID_ADDRESS", "اختر عنواناً محفوظاً أو اكتب عنوان التوصيل.");
  const address = input.address as Record<string, unknown>;
  const fields = {
    recipientName: requiredText(address.recipientName, "recipientName", 240),
    fullAddress: requiredText(address.fullAddress, "fullAddress", 1000),
    city: requiredText(address.city, "city", 120),
    governorate: requiredText(address.governorate, "governorate", 120),
    phoneContactNormalized: normalizePhone(address.phoneContact),
    landmark: landmarkOf(address.landmark),
  };
  // The same address typed again reuses the row on file: every order used to add one more.
  const same = await tx.customerAddress.findFirst({ where: { storeId, customerId, ...fields } });
  if (same) return same;
  // Review 3, ٣٩: a full book is not grown from checkout — the address serves this order only.
  const saved = await tx.customerAddress.count({ where: { storeId, customerId } });
  if (saved >= MAX_SAVED_ADDRESSES) return fields;
  // ق-464: his first address is the one the next checkout opens on.
  const isDefault = saved === 0;
  return tx.customerAddress.create({ data: { storeId, customerId, ...fields, isDefault } });
}

/**
 * ق-162 — the governorates THIS store delivers to, for an anonymous shopper.
 *
 * Public on purpose: a person choosing where to have something delivered has
 * not signed in yet, and asking him to register before he can see whether the
 * shop reaches his city is a door that loses him.
 *
 * It answers only what is ENABLED. A new store starts with every governorate on (ق-476); one
 * whose merchant switched them all off delivers nowhere, and the storefront says so out loud
 * instead of accepting a cart and refusing it at the last step.
 */
export async function publicDeliveryAreas(storeId: string) {
  const rates = await prisma.deliveryRate.findMany({
    where: { storeId, isEnabled: true },
    select: { governorate: true, amountIqd: true, minDays: true, maxDays: true },
  });
  const order = new Map(GOVERNORATE_KEYS.map((key, index) => [key, index]));
  return rates
    .map((rate) => ({
      key: rate.governorate,
      name: governorateLabel(rate.governorate),
      amountIqd: rate.amountIqd,
      ...withDays(rate), // ج-7
    }))
    .sort((a, b) => (order.get(a.key) ?? 99) - (order.get(b.key) ?? 99));
}

/**
 * ق-162 — resolves whatever was stored on the address to the KEY the rates use.
 *
 * The shopper now picks from a list, so new addresses already carry the key.
 * But an address saved before that carries whatever he typed — «بغداد», or
 * «بصرة» without its article — and refusing those would break checkout for the
 * very people the fix is for. `toGovernorateKey` maps them; anything it does
 * not recognise is passed through unchanged, so the failure stays «this store
 * does not deliver there» rather than «we could not read your address».
 */
export async function deliveryRateForGovernorate(
  tx: Prisma.TransactionClient,
  storeId: string,
  governorate: string
) {
  const key = toGovernorateKey(governorate) ?? governorate;
  const rate = await tx.deliveryRate.findFirst({
    where: { storeId, governorate: key, isEnabled: true },
    select: { governorate: true, amountIqd: true, minDays: true, maxDays: true },
  });
  if (!rate) {
    throw new HttpError(
      422,
      "DELIVERY_UNAVAILABLE_FOR_GOVERNORATE",
      `هذا المتجر لا يوصّل إلى ${governorateLabel(key)} حالياً. اختر محافظة أخرى أو تواصل مع المتجر.`
    );
  }
  return rate;
}

/**
 * The fee a checkout charges: none for a cart with no place to go (ق-318), none at the counter
 * (M5 pick-up, keyed to the address's governorate for the record), else the store's rate.
 */
export async function checkoutDeliveryRate(
  tx: Prisma.TransactionClient,
  storeId: string,
  { governorate }: { governorate: string | null },
  pickup: boolean
) {
  if (governorate === null) return { governorate: null, amountIqd: 0 };
  if (pickup) return { governorate: toGovernorateKey(governorate) ?? governorate, amountIqd: 0 };
  return deliveryRateForGovernorate(tx, storeId, governorate);
}

/** The address a checkout ships to; the buyer for an all-digital cart (ق-318) or a pick-up. */
export async function addressOrDigitalContact(
  tx: Prisma.TransactionClient,
  storeId: string,
  customerId: string,
  input: CheckoutInput,
  variantIds: string[]
) {
  if (await cartIsAllDigital(tx, variantIds)) return buyerContact(tx, storeId, customerId);
  if (input.fulfilment === "pickup")
    // ق-525
    return whoCollects(await buyerContact(tx, storeId, customerId), input.contact);
  return addressForCheckout(tx, storeId, customerId, input);
}

export async function deliveryQuote(storeId: string, customerId: string, addressId: string) {
  const address = await prisma.customerAddress.findFirst({
    where: { id: addressId, storeId, customerId },
    select: { governorate: true },
  });
  if (!address) throw new HttpError(404, "RESOURCE_NOT_FOUND", "العنوان غير موجود.");
  const rate = await deliveryRateForGovernorate(prisma, storeId, address.governorate);
  return { governorate: rate.governorate, amountIqd: rate.amountIqd, ...withDays(rate) };
}
