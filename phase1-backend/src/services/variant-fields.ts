/**
 * A variant's free-form fields, read from a request body: the options object (ق-203) and the
 * colour swatch (ideas study ك-2). Each returns undefined when the body leaves the field out,
 * so a PATCH keeps what is stored.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../auth/auth.errors.js";

export function variantOptions(value: unknown) {
  if (value === undefined) return undefined;
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new HttpError(422, "INVALID_INPUT", "خصائص الخيار غير صالحة.");
  if (JSON.stringify(value).length > 2000)
    throw new HttpError(422, "INVALID_INPUT", "خصائص الخيار حتى 2000 حرف.");
  return value as Prisma.InputJsonObject;
}

/** `#rrggbb` (any case, stored lower-case), or null to clear it. */
export function variantSwatch(value: unknown): string | null | undefined {
  if (value === undefined || value === null) return value;
  if (typeof value !== "string" || !/^#[0-9a-fA-F]{6}$/.test(value))
    throw new HttpError(422, "INVALID_INPUT", "لون الخيار يُكتب بصيغة #rrggbb.");
  return value.toLowerCase();
}
