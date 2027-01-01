/** ق-565 — «أقرب نقطة دالة»: where a delivery goes, asked of whoever orders. */
export const LANDMARK_MIN = 3;
export const LANDMARK_MAX = 300;

/** An address saved with a street beside its landmark says both, in one line. */
export function placeOf(saved: { fullAddress: string; landmark: string | null }) {
  return [saved.fullAddress, saved.landmark].filter(Boolean).join(" — ");
}
