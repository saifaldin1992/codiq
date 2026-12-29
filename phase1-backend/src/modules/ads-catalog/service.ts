/** ق-569 — the link of a store's product file: made once, and what the merchant reads beside it. */
import { randomBytes } from "node:crypto";
import { HttpError } from "../../auth/auth.errors.js";
import { assertCapabilityAvailable } from "../../services/availability.service.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { storeFeatureStopped } from "../../services/entitlement/switches.js";
import { LIVE } from "../../services/soft-delete/constants.js";
import { storeUrlOf } from "../../services/storefront-seo.service.js";
import { closedForOrdersNote, ORDERING_STATE_SELECT } from "../market-stores/closed-for-orders.js";
import { adsCatalogFile, IN_FILE } from "./file.js";

type Store = { id: string; slug: string; merchantId: string };

const pathOf = (slug: string, key: string) =>
  `/api/store/${encodeURIComponent(slug)}/ads-catalog/${key}/products.csv`;

/**
 * The link is on the platform's own address, whatever the store's: he pastes it once, and a domain
 * may be let go. The pages the file names are the store's.
 */
export async function adsCatalogView(store: Store, origin: string) {
  const db = await dbForStore(store.id);
  const selling = { ...LIVE, storeId: store.id, isActive: true };
  const [settings, products, noPicture, prescription] = await Promise.all([
    db.storeMarketingSettings.findUnique({
      where: { storeId: store.id },
      select: { adsCatalogKey: true },
    }),
    db.product.count({ where: { ...LIVE, ...IN_FILE, storeId: store.id } }),
    db.product.count({
      where: { ...selling, requiresPrescription: false, images: { none: {} } },
    }),
    db.product.count({ where: { ...selling, requiresPrescription: true } }),
  ]);
  const key = settings?.adsCatalogKey;
  return {
    link: key ? `${origin}${pathOf(store.slug, key)}` : null,
    products,
    leftOut: { noPicture, prescription },
  };
}

/** Asked for twice, it is the same link: what he pasted keeps working. */
export async function makeAdsCatalogLink(storeId: string) {
  const db = await dbForStoreWrite(storeId);
  await db.storeMarketingSettings.createMany({ data: { storeId }, skipDuplicates: true });
  await db.storeMarketingSettings.updateMany({
    where: { storeId, adsCatalogKey: null },
    data: { adsCatalogKey: randomBytes(18).toString("base64url") },
  });
}

/** Refuses while the platform has it off; a store that is closed itself still has its file. */
async function openHere(store: Store) {
  await assertCapabilityAvailable("marketing.ads_catalog", store).catch((refusal) => {
    if (!(refusal instanceof HttpError) || refusal.details?.source !== "store") throw refusal;
  });
}

/** What the link answers. A store that takes no orders now has all its products out of stock. */
export async function readAdsCatalog(store: Store, key: string, origin: string) {
  await openHere(store);
  const row = await (await dbForStore(store.id)).store.findFirst({
    where: { id: store.id, marketingSettings: { adsCatalogKey: key } },
    select: { name: true, slug: true, customDomain: true, ...ORDERING_STATE_SELECT },
  });
  if (!row || (await storeFeatureStopped(store.id, "social_pixels")))
    throw new HttpError(404, "RESOURCE_NOT_FOUND", "هذا الرابط غير موجود أو توقف.");
  const url = storeUrlOf(row, origin);
  return adsCatalogFile({
    id: store.id,
    name: row.name,
    url,
    picturesUrl: url.replace("/store/", "/api/store/"),
    takesOrders: (await closedForOrdersNote(row, new Date(), store.id)) === null,
  });
}
