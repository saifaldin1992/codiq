import { HttpError } from "../../auth/auth.errors.js";

/**
 * The points the shopper asked to spend: none, or a whole number. Platform review 3: -5, 1.5 and
 * «abc» used to become «no points» here, before the redemption's own check could refuse them — the
 * order went through at full price while the shopper believed his points were applied.
 */
export function requestedLoyaltyPoints(value: unknown): number {
  if (value === undefined || value === null || value === "") return 0;
  const points = Number(value);
  if (!Number.isInteger(points) || points < 0)
    throw new HttpError(
      422,
      "INVALID_LOYALTY_POINTS",
      "عدد النقاط يجب أن يكون رقماً صحيحاً موجباً."
    );
  return points;
}
