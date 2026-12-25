/**
 * ق-505 — who stands behind a store: its legal name and its licence number, written by the
 * merchant and shown at the foot of every page of his store. What he left empty is not shown.
 */
import type { Prisma } from "@prisma/client";
import type { UpdateStorefrontSettingsInput } from "../http/schemas/storefront-config.schema.js";

export const LEGAL_SELECT = { legalName: true, licenceNumber: true } as const;
type LegalRow = { legalName: string | null; licenceNumber: string | null };

export const legalSettings = ({ legalName, licenceNumber }: LegalRow) => ({
  legalName,
  licenceNumber,
});

/** `""` or null clears one; the schema has already trimmed and capped both. */
export function legalUpdate(input: UpdateStorefrontSettingsInput): Prisma.StoreUpdateInput {
  return {
    ...(input.legalName !== undefined ? { legalName: input.legalName || null } : {}),
    ...(input.licenceNumber !== undefined ? { licenceNumber: input.licenceNumber || null } : {}),
  };
}

export function publicLegal({ legalName: name, licenceNumber: licence }: LegalRow) {
  if (!name && !licence) return undefined;
  return { ...(name ? { name } : {}), ...(licence ? { licence } : {}) };
}
