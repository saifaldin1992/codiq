/** The market profile while it is being written, and what is sent of it. */
import { t } from "@/i18n";
import { decimalNumber } from "@/lib/whole-number";
import { WEEKDAYS } from "@/market/market-types";
import type { Day, Profile } from "./market-profile-types";

export type Draft = {
  businessType: string;
  governorateKey: string;
  districtId: string;
  latitude: string;
  longitude: string;
  pickupEnabled: boolean;
  hours: Day[];
};

export function draftOf(profile: Profile["profile"]): Draft {
  return {
    businessType: profile.businessType ?? "",
    governorateKey: profile.governorateKey ?? "",
    districtId: profile.districtId ? String(profile.districtId) : "",
    latitude: profile.latitude?.toString() ?? "",
    longitude: profile.longitude?.toString() ?? "",
    pickupEnabled: profile.pickupEnabled,
    hours: profile.openingHours,
  };
}

/** Blank is «no point»; anything typed that is no number is asked about, not dropped. */
function coordinate(text: string): number | null {
  if (!text.trim()) return null;
  const value = decimalNumber(text);
  if (value === null) throw new Error(t("marketProfile.badPoint"));
  return value;
}

/** An open day needs both its hours. */
function openDay(day: Day) {
  if (!day.opensAt || !day.closesAt)
    throw new Error(t("marketProfile.halfDay", { day: WEEKDAYS[day.weekday] }));
  return { weekday: day.weekday, opensAt: day.opensAt, closesAt: day.closesAt };
}

export function profileBody(draft: Draft) {
  return {
    businessType: draft.businessType.trim() || null,
    governorateKey: draft.governorateKey || null,
    districtId: draft.districtId ? Number(draft.districtId) : null,
    latitude: coordinate(draft.latitude),
    longitude: coordinate(draft.longitude),
    pickupEnabled: draft.pickupEnabled,
    openingHours: draft.hours.filter((day) => day.opensAt !== null).map(openDay),
  };
}
