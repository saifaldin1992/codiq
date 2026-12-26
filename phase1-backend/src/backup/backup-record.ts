/**
 * ق-527 — the backup writes down that it finished, and the health watch mails the owner when the
 * last one is too old. A copy that could not be written down is still a copy: the caller goes on,
 * and the owner is told of a late one, which is the safe mistake of the two.
 */
import type { PrismaClient } from "@prisma/client";

const HOUR_MS = 60 * 60 * 1000;
/** One copy every six hours (.github/workflows/backup.yml): two were missed, and an hour more. */
const LATE_AFTER_MS = 13 * HOUR_MS;

export async function recordBackup(
  db: Pick<PrismaClient, "platformBackup">,
  copy: { finishedAt: Date; bytes: number }
) {
  await db.platformBackup.create({
    data: { finishedAt: copy.finishedAt, bytes: BigInt(copy.bytes) },
  });
}

/**
 * Since when there has been no copy, if that is too long; null when all is well. Only a deployed
 * platform is expected to have one at all, and it is given the same time from its first owner on.
 */
export async function noBackupSince(
  db: Pick<PrismaClient, "platformBackup" | "platformOwner">,
  now: Date
): Promise<Date | null> {
  const last = await db.platformBackup.findFirst({ orderBy: { finishedAt: "desc" } });
  let since = last?.finishedAt;
  if (!since && process.env.NODE_ENV === "production") {
    const first = await db.platformOwner.findFirst({ orderBy: { createdAt: "asc" } });
    since = first?.createdAt;
  }
  return since && now.valueOf() - since.valueOf() > LATE_AFTER_MS ? since : null;
}
