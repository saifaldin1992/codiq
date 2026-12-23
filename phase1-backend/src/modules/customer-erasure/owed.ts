/**
 * ق-420 — what an erasure owes once its rows are gone: the pictures deleted from storage, and the
 * note that says «this account was deleted» kept outside the database. Tried at once, and again by
 * the worker until both are done.
 */
import type { PrismaClient } from "@prisma/client";
import { dbForPlatformDesk } from "../../db/tenant-router.js";
import { logger } from "../../logging/logger.js";
import {
  deleteObjectsOrThrow,
  putErasureNote,
  type ErasedKind,
} from "../../services/storage/erasure-notes.js";

const BATCH = 100;

/** Never throws: the account is deleted either way, and what is left stays owed. */
export async function settleErasure(db: PrismaClient, id: string): Promise<boolean> {
  const row = await db.customerErasure.findUniqueOrThrow({ where: { id } });
  try {
    await putErasureNote({ kind: row.subjectKind as ErasedKind, id: row.subjectId });
    await deleteObjectsOrThrow(row.objectKeys);
  } catch (error) {
    logger.error("erasure.owed", { erasureId: id, objects: row.objectKeys.length, err: error });
    return false;
  }
  await db.customerErasure.update({
    where: { id },
    data: { objectKeys: [], completedAt: new Date() },
  });
  return true;
}

export async function settleOwedErasures(): Promise<number> {
  const db = dbForPlatformDesk();
  const owed = await db.customerErasure.findMany({
    where: { completedAt: null },
    orderBy: { createdAt: "asc" },
    take: BATCH,
    select: { id: true },
  });
  let settled = 0;
  for (const { id } of owed) if (await settleErasure(db, id)) settled += 1;
  return settled;
}
