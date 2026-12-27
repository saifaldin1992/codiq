/**
 * ق-478 — a product's pictures: what a file may be, how many one product carries, and the calls
 * that add, remove and order them. The numbers are the server's own (storage/validate.ts and
 * services/product-images.service.ts), said the same way in the form and in the edit panel.
 */
import { t } from "@/i18n";
import { dashboardApi, dashboardFetch } from "./dashboard-api";

export const PICTURES_MAX = 8;
export const PICTURE_MB = 15;
export const PICTURE_TYPES = "image/jpeg,image/png,image/webp";

export type ProductPicture = {
  id: string;
  contentType: string;
  byteSize: number;
  sortOrder: number;
};

/** Why these files cannot be added to a product holding `held` pictures, or null. */
export function refusePictures(files: File[], held = 0): string | null {
  if (held + files.length > PICTURES_MAX)
    return t("productPictures.tooMany", { max: PICTURES_MAX, held });
  if (files.some((file) => /hei[cf]$/i.test(file.type) || /\.hei[cf]$/i.test(file.name)))
    return t("productPictures.heic");
  const types = PICTURE_TYPES.split(",");
  const bad = files.some(
    (file) => !types.includes(file.type) || file.size > PICTURE_MB * 1024 * 1024
  );
  return bad ? t("productPictures.badFile", { mb: PICTURE_MB }) : null;
}

type Pictures = { images: ProductPicture[] };

export async function uploadPictures(url: string, files: File[]) {
  const form = new FormData();
  files.forEach((file) => form.append("images", file));
  return (await dashboardFetch<Pictures>(url, { method: "POST", body: form })).images;
}

export const removePicture = async (url: string, id: string) =>
  (await dashboardApi<Pictures>(`${url}/${id}`, { method: "DELETE" })).images;

export const orderPictures = async (url: string, imageIds: string[]) =>
  (
    await dashboardApi<Pictures>(`${url}/order`, {
      method: "PUT",
      body: JSON.stringify({ imageIds }),
    })
  ).images;

/** The list with one picture a place earlier (-1) or later (+1). */
export function movedPicture(ids: string[], index: number, step: -1 | 1): string[] {
  const next = [...ids];
  const [picture] = next.splice(index, 1);
  next.splice(index + step, 0, picture!);
  return next;
}
