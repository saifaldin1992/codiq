/**
 * codiq phase 20B-3 — ad pixels (D-26): store_marketing_settings service.
 *
 * STRICT server-side format validation is the injection defense line: a pixel
 * id that does not match its exact official shape is refused with 422 — no
 * angle bracket, quote, or script fragment can ever be stored, and the public
 * config re-validates on the way out (defense in depth). The storefront is the
 * ONLY surface that ever loads these ids (StorefrontProvider is the single
 * injection point — dashboards never mount it).
 *
 * Future CSP note (D-34): when helmet lands, the script-src/connect-src
 * allowlist for STOREFRONT pages only is:
 *   connect.facebook.net, analytics.tiktok.com, www.googletagmanager.com
 * Dashboard pages get NO third-party script origin. The policy must ALSO
 * include worker-src 'self' (and a script-src 'self' covering /sw.js) or
 * shipped POS-offline dies silently — the till's service worker just stops
 * registering.
 */
import { HttpError } from "../auth/auth.errors.js";
import { prisma } from "../db/prisma.js";
import { metaPurchasesAccess } from "./meta-purchases-access.js";
import {
  assertPlanSwitch,
  planSwitchesView,
  storeFeaturesStopped,
} from "./entitlement/switches.js";

const META_PIXEL_ID_PATTERN = /^[0-9]{5,20}$/;
const TIKTOK_PIXEL_ID_PATTERN = /^[A-Z0-9]{10,30}$/;
const GA4_MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]{4,20}$/;
// ت-3: Snap shows the id as a UUID; it is stored lower-case, the way the pixel snippet uses it.
const SNAP_PIXEL_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** `feature`: what a plan opens it with. ق-539: Meta and TikTok apart from Snap and Google. */
const PIXEL_FIELDS = [
  {
    key: "metaPixelId",
    feature: "social_pixels",
    pattern: META_PIXEL_ID_PATTERN,
    label: "رقم بكسل Meta",
    hint: "أرقام فقط (5–20 خانة)",
  },
  {
    key: "tiktokPixelId",
    feature: "social_pixels",
    pattern: TIKTOK_PIXEL_ID_PATTERN,
    label: "رقم بكسل TikTok",
    hint: "أحرف إنجليزية كبيرة وأرقام (10–30 خانة)",
  },
  {
    key: "ga4MeasurementId",
    feature: "integrations",
    pattern: GA4_MEASUREMENT_ID_PATTERN,
    label: "رقم القياس في Google Analytics",
    hint: "يبدأ بحرف G وبعده شرطة، ثم أحرف كبيرة وأرقام",
  },
  {
    key: "snapPixelId",
    feature: "integrations",
    pattern: SNAP_PIXEL_ID_PATTERN,
    label: "رقم بكسل Snapchat",
    hint: "انسخه كما يظهر: ثماني خانات ثم أربع ثم أربع ثم أربع ثم اثنتا عشرة",
  },
] as const;
type PixelFieldKey = (typeof PIXEL_FIELDS)[number]["key"];

interface MarketingSettingsView {
  metaPixelId: string | null;
  tiktokPixelId: string | null;
  ga4MeasurementId: string | null;
  snapPixelId: string | null;
  isEnabled: boolean;
}

function view(
  settings: {
    metaPixelId: string | null;
    tiktokPixelId: string | null;
    ga4MeasurementId: string | null;
    snapPixelId: string | null;
    isEnabled: boolean;
  } | null
): MarketingSettingsView {
  return {
    metaPixelId: settings?.metaPixelId ?? null,
    tiktokPixelId: settings?.tiktokPixelId ?? null,
    ga4MeasurementId: settings?.ga4MeasurementId ?? null,
    snapPixelId: settings?.snapPixelId ?? null,
    isEnabled: settings?.isEnabled === true,
  };
}

export async function marketingSettingsView(storeId: string): Promise<MarketingSettingsView> {
  return view(await prisma.storeMarketingSettings.findUnique({ where: { storeId } }));
}

/** ق-539: an id is written only by a plan that opens it, the switch by one that opens any. */
export async function assertPixelsInPlan(merchantId: string, body: Record<string, unknown>) {
  const { switches } = await planSwitchesView(merchantId);
  const shut = PIXEL_FIELDS.filter((field) => !switches[field.feature]);
  const refused =
    shut.find((field) => body[field.key]) ?? (shut.length === PIXEL_FIELDS.length && shut[0]);
  if (refused) await assertPlanSwitch(merchantId, refused.feature);
}

/**
 * settings.manage write path. Each id field: undefined = keep, null/"" = clear,
 * anything else must match the exact official format or the whole write is 422.
 */
export async function updateMarketingSettings(
  storeId: string,
  body: Record<string, unknown>
): Promise<MarketingSettingsView> {
  const data: Partial<Record<PixelFieldKey, string | null>> & { isEnabled?: boolean } = {};
  for (const field of PIXEL_FIELDS) {
    const value = body[field.key];
    if (value === undefined) continue;
    if (value === null || value === "") {
      data[field.key] = null;
      continue;
    }
    const trimmed = typeof value === "string" ? value.trim() : "";
    const candidate = field.key === "snapPixelId" ? trimmed.toLowerCase() : trimmed;
    if (typeof value !== "string" || !field.pattern.test(candidate)) {
      throw new HttpError(
        422,
        "INVALID_PIXEL_FORMAT",
        `${field.label} غير صحيح — ${field.hint}.`
      );
    }
    data[field.key] = candidate;
  }
  if (body.isEnabled !== undefined) {
    if (typeof body.isEnabled !== "boolean")
      throw new HttpError(422, "INVALID_INPUT", "isEnabled يجب أن يكون true أو false.");
    data.isEnabled = body.isEnabled;
  }
  const saved = await prisma.storeMarketingSettings.upsert({
    where: { storeId },
    create: {
      storeId,
      metaPixelId: data.metaPixelId ?? null,
      tiktokPixelId: data.tiktokPixelId ?? null,
      ga4MeasurementId: data.ga4MeasurementId ?? null,
      snapPixelId: data.snapPixelId ?? null,
      isEnabled: data.isEnabled ?? false,
    },
    update: data,
  });
  return view(saved);
}

/**
 * Public storefront config: pixels are present ONLY when the store enabled the
 * integration AND at least one id passes its format check again (a row written
 * before some future validation change can never leak an unvalidated value).
 * Disabled or empty settings return null — the route then omits the key.
 */
type PublicPixels = {
  metaPixelId?: string;
  tiktokPixelId?: string;
  ga4MeasurementId?: string;
  snapPixelId?: string;
  /** ق-570: said when the server tells Meta of this store's orders, so the shopper is asked. */
  ordersToMeta?: true;
};

export async function publicPixelsConfig(
  storeId: string
): Promise<PublicPixels | null> {
  const settings = await prisma.storeMarketingSettings.findUnique({ where: { storeId } });
  if (!settings?.isEnabled) return null;
  const stopped = await storeFeaturesStopped(storeId, ["social_pixels", "integrations"]);
  const pixels: PublicPixels = {};
  for (const { key, pattern, feature } of PIXEL_FIELDS) {
    const id = settings[key];
    if (id && pattern.test(id) && !stopped.includes(feature)) pixels[key] = id;
  }
  const tells = pixels.metaPixelId && settings.metaKeySealed;
  if (tells && (await metaPurchasesAccess(storeId))) pixels.ordersToMeta = true;
  return Object.keys(pixels).length ? pixels : null;
}
