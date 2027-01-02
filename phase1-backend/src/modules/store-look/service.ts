/**
 * ق-509 — what makes a store look like itself: logo, colour, font, phone icon, cover. One save
 * writes them together, so a shopper never meets the new logo on the old colour.
 *
 * The order of a save: the plan's room is checked for all the new pictures at once, the new bytes
 * are kept, the row is written, and only then do the replaced bytes go. A save that fails takes
 * back what it had kept.
 */
import type { Prisma } from "@prisma/client";
import { DEFAULT_STORE_FONT, type StoreFont } from "../../../../shared/storefront/theme.js";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { assertImageReplacementAllowed } from "../../services/entitlement.service.js";
import { assertPlanSwitch } from "../../services/entitlement/switches.js";
import {
  deleteStoreLookObjects,
  getStoreLogoBytes,
  putStoreLookPicture,
} from "../../services/product-image-storage.service.js";
import { logoOnColour, squareIcon } from "../../services/logo-on-colour.js";
import { storeAppIconPath, storeCoverPath, storeLogoPath } from "../../services/store-pictures.js";
import { drawnAccent } from "../../services/storefront-theme.js";
import type { StoreLookInput } from "./schema.js";

export const LOOK_PICTURES = ["logo", "icon", "cover"] as const;
type LookPicture = (typeof LOOK_PICTURES)[number];
type Files = Partial<Record<LookPicture, Express.Multer.File>>;
type Stored = { objectKey: string; contentType: string; byteSize: number };

/** The three columns each picture lives in. */
const COLUMNS = {
  logo: ["logoObjectKey", "logoContentType", "logoByteSize"],
  icon: ["appIconObjectKey", "appIconContentType", "appIconByteSize"],
  cover: ["coverObjectKey", "coverContentType", "coverByteSize"],
} as const satisfies Record<LookPicture, readonly (keyof Prisma.StoreSelect)[]>;

const SELECT = {
  slug: true,
  name: true,
  headline: true,
  themeAccent: true,
  themeFont: true,
  logoObjectKey: true,
  logoContentType: true,
  logoByteSize: true,
  appIconObjectKey: true,
  appIconContentType: true,
  appIconByteSize: true,
  coverObjectKey: true,
  coverContentType: true,
  coverByteSize: true,
} satisfies Prisma.StoreSelect;
type Row = Prisma.StoreGetPayload<{ select: typeof SELECT }>;

function view(row: Row) {
  return {
    storeSlug: row.slug,
    name: row.name,
    headline: row.headline,
    accent: row.themeAccent,
    font: row.themeFont as StoreFont,
    logo: storeLogoPath(row.slug, row.logoObjectKey),
    /** The merchant's own; without one the icon is made from the logo and the colour. */
    icon: row.appIconObjectKey ? storeAppIconPath(row) : null,
    cover: storeCoverPath(row.slug, row.coverObjectKey),
  };
}

async function read(storeId: string): Promise<Row> {
  const db = await dbForStore(storeId);
  return db.store.findUniqueOrThrow({ where: { id: storeId }, select: SELECT });
}

export const storeLook = async (storeId: string) => view(await read(storeId));

const columns = (name: LookPicture, stored: Stored | null) => ({
  [COLUMNS[name][0]]: stored?.objectKey ?? null,
  [COLUMNS[name][1]]: stored?.contentType ?? null,
  [COLUMNS[name][2]]: stored?.byteSize ?? null,
});

/** One question to the plan for the whole save: what comes in, less what it replaces. */
async function assertRoom(merchantId: string, current: Row, files: Files) {
  const sent = LOOK_PICTURES.filter((name) => files[name]);
  if (sent.length === 0) return;
  const total = (sizes: number[]) => sizes.reduce((sum, size) => sum + size, 0);
  const incoming = total(sent.map((name) => files[name]!.size));
  const replaced = total(sent.map((name) => current[COLUMNS[name][2]] ?? 0));
  await assertImageReplacementAllowed(merchantId, incoming, replaced || null, "لحفظ صور متجرك");
}

export async function saveStoreLook(
  store: { id: string; merchantId: string },
  input: StoreLookInput,
  files: Files
) {
  const current = await read(store.id);
  // ق-558: the logo and the colour are in every plan; another font is what «الثيمات» opens.
  if (input.font && ![current.themeFont, DEFAULT_STORE_FONT].includes(input.font))
    await assertPlanSwitch(store.merchantId, "themes");
  await assertRoom(store.merchantId, current, files);
  const data: Prisma.StoreUpdateInput = {
    ...(input.accent !== undefined ? { themeAccent: input.accent } : {}),
    ...(input.font !== undefined ? { themeFont: input.font } : {}),
  };
  const kept: string[] = [];
  const replaced: string[] = [];
  let saved: Row;
  try {
    for (const name of LOOK_PICTURES) {
      const file = files[name];
      if (!file && !input[name]) continue;
      const stored = file ? await putStoreLookPicture(name, store.id, file) : null;
      if (stored) kept.push(stored.objectKey);
      Object.assign(data, columns(name, stored));
      const old = current[COLUMNS[name][0]];
      if (old) replaced.push(old);
    }
    const db = await dbForStoreWrite(store.id);
    saved = await db.store.update({ where: { id: store.id }, data, select: SELECT });
  } catch (error) {
    await deleteStoreLookObjects(kept);
    throw error;
  }
  await deleteStoreLookObjects(replaced);
  return view(saved);
}

const none = () => new HttpError(404, "RESOURCE_NOT_FOUND", "لا توجد صورة هنا.");

export async function storeCover(storeId: string) {
  const { coverObjectKey: key, coverContentType: contentType } = await read(storeId);
  if (!key || !contentType) throw none();
  return { bytes: await getStoreLogoBytes(key), contentType };
}

/** The phone's icon, always square: the merchant's own, or the logo on the store's colour. */
const ICON_SIDE = 512;
export async function storeAppIcon(storeId: string) {
  const row = await read(storeId);
  const objectKey = row.appIconObjectKey ?? row.logoObjectKey;
  if (!objectKey) throw none();
  const picture = { objectKey, read: () => getStoreLogoBytes(objectKey) };
  const bytes = row.appIconObjectKey
    ? await squareIcon(picture, ICON_SIDE)
    : await logoOnColour(picture, drawnAccent(row.themeAccent), { side: ICON_SIDE, format: "png" });
  return { bytes, contentType: "image/png" };
}
