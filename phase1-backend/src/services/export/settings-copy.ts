/**
 * Decision ق-321 — the store's settings travel in the copy (settings.json) and come back with
 * «استعادة من نسخة»: the storefront's look and words, the order thresholds and return window, the
 * invoice, the loyalty numbers and (ق-429) the delivery rates. Each section passes the very schema
 * its own screen uses and is saved through the same service, so a hand-edited file can carry
 * nothing a screen could not save. A section that fails is named and left alone; the others still
 * go in. The store's name, domain, plan, state and identity are never in the file — they are not
 * settings, they are who the store is.
 */
import { z } from "zod";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { HEX_COLOUR, STORE_FONTS } from "../../../../shared/storefront/theme.js";
import { invoiceSettingsSchema } from "../../http/schemas/invoice-settings.schema.js";
import { loyaltySettingsSchema } from "../../http/schemas/loyalty.schema.js";
import { updateDeliveryRateSchema } from "../../http/schemas/orders.schema.js";
import { updateStorefrontSettingsSchema } from "../../http/schemas/storefront-config.schema.js";
import { assertCapabilityAvailable } from "../availability.service.js";
import { listDeliveryRates, updateDeliveryRate } from "../delivery-rates.service.js";
import { freeDeliveryFrom, setFreeDeliveryFrom } from "../free-delivery.service.js";
import { RETURN_REVERSAL_WINDOW_DAYS } from "../finance/ledger.js";
import { readInvoiceSettings, saveInvoiceSettings } from "../invoice-settings.service.js";
import { updateLoyaltySettings } from "../loyalty.service.js";
import { TERMS_SELECT } from "../storefront/order-terms.js";
import {
  STOREFRONT_FIELDS,
  storefrontSettings,
  updateStorefrontSettings,
} from "../storefront-config.service.js";

const FORMAT = "codiq-store-settings";
const days = (max: number) => z.number().int().min(1).max(max);
const ordersSchema = z
  .object({
    lateAfterDaysBaghdad: days(60),
    lateAfterDaysOther: days(60),
    returnWindowDays: days(RETURN_REVERSAL_WINDOW_DAYS),
    // ق-526: absent from a copy made before it.
    minOrderIqd: z.number().int().positive().max(2_000_000_000).nullable().optional(),
    askSecondPhone: z.boolean().optional(),
    askOrderNote: z.boolean().optional(),
  })
  .strict();

/** ق-429 — a price per governorate; the service holds each to the platform's ceiling. */
const deliverySchema = z
  .object({
    rates: z.array(updateDeliveryRateSchema.extend({ governorate: z.string().max(80) })).max(40),
    freeFromIqd: z.number().int().positive().max(2_000_000_000).nullable().optional(), // ق-524
  })
  .strict();

async function saveDeliveryRates(storeId: string, value: z.infer<typeof deliverySchema>) {
  for (const { governorate, ...rate } of value.rates)
    await updateDeliveryRate(storeId, governorate, rate);
  if (value.freeFromIqd !== undefined) await setFreeDeliveryFrom(storeId, value.freeFromIqd);
}

async function deliverySection(storeId: string) {
  const rates = await listDeliveryRates(storeId);
  return {
    freeFromIqd: await freeDeliveryFrom(storeId),
    rates: rates.map(({ governorate, amountIqd, isEnabled, minDays, maxDays }) => ({
      governorate,
      amountIqd,
      isEnabled,
      days: minDays === null || maxDays === null ? null : { min: minDays, max: maxDays },
    })),
  };
}

/** ق-509 — the colour and the font of «هوية متجري»; its pictures travel as files. */
const lookSchema = z
  .object({
    accent: z.string().regex(HEX_COLOUR).nullable().optional(),
    font: z.enum(STORE_FONTS).optional(),
  })
  .strict();

const saveLook = async (storeId: string, { accent, font }: z.infer<typeof lookSchema>) =>
  (await dbForStoreWrite(storeId)).store.update({
    where: { id: storeId },
    data: { themeAccent: accent, themeFont: font },
  });

/** A copy made before ق-509 wrote the colour and the font among the storefront's settings. */
function withLook(file: Record<string, unknown>) {
  const { themeAccent: accent, themeFont: font, ...storefront } = Object(file.storefront);
  if (file.look || (accent === undefined && font === undefined)) return file;
  return { ...file, storefront, look: { accent, font } };
}

type Store = { id: string; merchantId: string };
type Section = {
  name: string;
  schema: z.ZodTypeAny;
  capability?: string;
  apply: (storeId: string, value: never) => Promise<unknown>;
};

const SECTIONS: Section[] = [
  { name: "storefront", schema: updateStorefrontSettingsSchema, apply: updateStorefrontSettings },
  { name: "look", schema: lookSchema, apply: saveLook },
  {
    name: "orders",
    schema: ordersSchema,
    apply: async (storeId: string, value: z.infer<typeof ordersSchema>) =>
      (await dbForStoreWrite(storeId)).store.update({ where: { id: storeId }, data: value }),
  },
  { name: "invoice", schema: invoiceSettingsSchema, apply: saveInvoiceSettings },
  {
    name: "loyalty",
    schema: loyaltySettingsSchema,
    capability: "offers.loyalty",
    apply: updateLoyaltySettings,
  },
  { name: "delivery", schema: deliverySchema, apply: saveDeliveryRates },
];

export async function exportSettingsJson(storeId: string) {
  const view = await storefrontSettings(storeId);
  const keys = Object.keys(STOREFRONT_FIELDS).filter((key) => key !== "name");
  const storefront: Record<string, unknown> = Object.fromEntries(
    keys.map((key) => [key, view[key as keyof typeof view]])
  );
  // A section with no title of its own reads back as "" — saved, that is «the default title».
  storefront.homeSections = view.homeSections.map(({ key, enabled, title }) => ({
    key,
    enabled,
    ...(title ? { title } : {}),
  }));
  const db = await dbForStore(storeId);
  const row = await db.store.findUniqueOrThrow({
    where: { id: storeId },
    select: {
      lateAfterDaysBaghdad: true,
      lateAfterDaysOther: true,
      returnWindowDays: true,
      ...TERMS_SELECT,
      themeAccent: true,
      themeFont: true,
      loyaltyEnabled: true,
      loyaltyEarnPer1000: true,
      loyaltyPointValueIqd: true,
    },
  });
  const { loyaltyEnabled, loyaltyEarnPer1000, loyaltyPointValueIqd, ...rest } = row;
  const { themeAccent: accent, themeFont: font, ...orders } = rest;
  const file = {
    format: FORMAT,
    version: 1,
    storefront,
    look: { accent, font },
    orders,
    invoice: await readInvoiceSettings(storeId),
    loyalty: {
      enabled: loyaltyEnabled,
      earnPer1000: loyaltyEarnPer1000,
      pointValueIqd: loyaltyPointValueIqd,
    },
    delivery: await deliverySection(storeId),
  };
  return Buffer.from(JSON.stringify(file, null, 2), "utf8");
}

function settingsFile(data: Buffer | undefined): Record<string, unknown> | null {
  if (!data) return null;
  try {
    const parsed = JSON.parse(data.toString("utf8")) as Record<string, unknown>;
    return parsed?.format === FORMAT ? withLook(parsed) : null;
  } catch {
    return null;
  }
}

async function usable(section: Section, store: Store) {
  if (!section.capability) return true;
  try {
    await assertCapabilityAvailable(section.capability, store);
    return true;
  } catch (error) {
    if (error instanceof HttpError) return false;
    throw error;
  }
}

/**
 * Valid sections are listed (and, unless dryRun, saved); the rest are named as refused. A
 * section that already says what the store says is neither: restoring a store's own fresh copy
 * has nothing to do.
 */
export async function restoreSettings(store: Store, data: Buffer | undefined, dryRun: boolean) {
  const file = settingsFile(data);
  const sections: string[] = [];
  const refused: string[] = [];
  if (!file) return { sections, refused };
  const current = JSON.parse((await exportSettingsJson(store.id)).toString("utf8"));
  for (const section of SECTIONS) {
    const raw = file[section.name];
    if (!raw || typeof raw !== "object") continue;
    if (JSON.stringify(raw) === JSON.stringify(current[section.name])) continue;
    const input = { ...(raw as Record<string, unknown>) };
    if (section.name === "storefront") delete input.name; // never the store's name
    const parsed = section.schema.safeParse(input);
    if (!parsed.success || !(await usable(section, store))) {
      refused.push(section.name);
      continue;
    }
    try {
      if (!dryRun) await section.apply(store.id, parsed.data as never);
      sections.push(section.name);
    } catch (error) {
      if (!(error instanceof HttpError)) throw error;
      refused.push(section.name);
    }
  }
  return { sections, refused };
}
