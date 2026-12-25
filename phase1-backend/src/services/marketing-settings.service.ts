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
import { storeFeatureStopped } from "./entitlement/switches.js";

const META_PIXEL_ID_PATTERN = /^[0-9]{5,20}$/;
const TIKTOK_PIXEL_ID_PATTERN = /^[A-Z0-9]{10,30}$/;
const GA4_MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]{4,20}$/;
// ت-3: Snap shows the id as a UUID; it is stored lower-case, the way the pixel snippet uses it.
const SNAP_PIXEL_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const PIXEL_FIELDS = [
  {
    key: "metaPixelId",
    pattern: META_PIXEL_ID_PATTERN,
    label: "رقم بكسل Meta",
    hint: "أرقام فقط (5–20 خانة)",
  },
  {
    key: "tiktokPixelId",
    pattern: TIKTOK_PIXEL_ID_PATTERN,
    label: "رقم بكسل TikTok",
    hint: "أحرف إنجليزية كبيرة وأرقام (10–30 خانة)",
  },
  {
    key: "ga4MeasurementId",
    pattern: GA4_MEASUREMENT_ID_PATTERN,
    label: "رقم القياس في Google Analytics",
    hint: "يبدأ بحرف G وبعده شرطة، ثم أحرف كبيرة وأرقام",
  },
  {
    key: "snapPixelId",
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
};

export async function publicPixelsConfig(
  storeId: string
): Promise<PublicPixels | null> {
  const settings = await prisma.storeMarketingSettings.findUnique({ where: { storeId } });
  if (!settings?.isEnabled || (await storeFeatureStopped(storeId, "integrations"))) return null;
  const pixels: PublicPixels = {};
  if (settings.metaPixelId && META_PIXEL_ID_PATTERN.test(settings.metaPixelId))
    pixels.metaPixelId = settings.metaPixelId;
  if (settings.tiktokPixelId && TIKTOK_PIXEL_ID_PATTERN.test(settings.tiktokPixelId))
    pixels.tiktokPixelId = settings.tiktokPixelId;
  if (settings.ga4MeasurementId && GA4_MEASUREMENT_ID_PATTERN.test(settings.ga4MeasurementId))
    pixels.ga4MeasurementId = settings.ga4MeasurementId;
  if (settings.snapPixelId && SNAP_PIXEL_ID_PATTERN.test(settings.snapPixelId))
    pixels.snapPixelId = settings.snapPixelId;
  return Object.keys(pixels).length ? pixels : null;
}
