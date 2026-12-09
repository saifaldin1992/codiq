import type { Prisma } from "@prisma/client";

/**
 * ق-227, widened in phase 32: does any team still employ this person — a store's (other than the
 * membership being removed) or a merchant's own? Raw, because «anywhere» crosses every store by
 * design. When the answer is no, the identity releases its address.
 */
export async function staffStillEmployed(
  tx: Prisma.TransactionClient,
  staffId: string,
  exceptMembershipId: string | null
): Promise<boolean> {
  const [row] = await tx.$queryRaw<Array<{ employed: boolean }>>`
    SELECT EXISTS (SELECT 1 FROM store_staff_memberships
                   WHERE staff_id = ${staffId}::uuid AND deleted_at IS NULL
                     AND id IS DISTINCT FROM ${exceptMembershipId}::uuid)
        OR EXISTS (SELECT 1 FROM merchant_memberships
                   WHERE staff_id = ${staffId}::uuid AND deleted_at IS NULL) AS employed`;
  return row.employed;
}
