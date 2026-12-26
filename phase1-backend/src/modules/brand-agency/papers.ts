/** ق-538 — the merchant's side: one photo of the paper, for one brand, with the day it ends. */
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import {
  deleteMarketImageObjects,
  putMarketImage,
} from "../../services/product-image-storage.service.js";
import { baghdadDay } from "../../services/store-traffic.service.js";
import { asDate } from "../../services/agency-badge.js";

const waiting = () =>
  new HttpError(409, "AGENCY_PAPER_WAITING", "ورقة هذه العلامة قيد المراجعة بالفعل.");

export function refuseEnded(endsOn: string) {
  if (endsOn < baghdadDay())
    throw new HttpError(422, "AGENCY_PAPER_ENDED", "انتهت هذه الورقة. أرسل ورقة سارية.");
}

export async function sendAgencyPaper(
  storeId: string,
  brandId: string,
  endsOn: string,
  file: Express.Multer.File | undefined
) {
  if (!file) throw new HttpError(422, "IMAGE_REQUIRED", "أرفق صورة واضحة لورقة الوكالة.");
  refuseEnded(endsOn);
  const brand = await (
    await dbForStore(storeId)
  ).storeBrand.findFirst({
    where: { id: brandId, storeId },
    select: { name: true, agencies: { where: { status: "pending" }, select: { id: true } } },
  });
  if (!brand) throw new HttpError(404, "RESOURCE_NOT_FOUND", "العلامة غير موجودة في هذا المتجر.");
  if (brand.agencies.length) throw waiting();
  const { objectKey, contentType } = await putMarketImage("agencies", file);
  try {
    const paper = { brandName: brand.name, paperEndsOn: asDate(endsOn), objectKey, contentType };
    const db = await dbForStoreWrite(storeId);
    await db.brandAgency.create({ data: { storeId, brandId, ...paper } });
  } catch (error) {
    await deleteMarketImageObjects([objectKey]).catch(() => undefined);
    // two at once: the partial unique index lets one through
    if ((error as { code?: string }).code === "P2002") throw waiting();
    throw error;
  }
}
