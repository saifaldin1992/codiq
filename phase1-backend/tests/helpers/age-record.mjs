/**
 * ق-401: records are written once, so a test that needs an OLD one cannot edit its date the plain
 * way. This runs one statement with the row triggers off, for that transaction only — a test's
 * clock, never a way around the rule: nothing under `src` may do it (a server role cannot).
 */
export async function ageRecords(prisma, sql) {
  await prisma.$transaction([
    prisma.$executeRawUnsafe("SET LOCAL session_replication_role = replica"),
    prisma.$executeRawUnsafe(sql),
  ]);
}
