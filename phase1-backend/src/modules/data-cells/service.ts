/**
 * ق-254 / ADR-007 — the control plane's record of where store data lives, read by the owner.
 *
 * Read-only by design in phase A: a store is moved only by an explicit, separately-built
 * operation (ADR-007 §6), never by editing a row from a screen. The connection string of a
 * dedicated cell is never read here; the owner sees the NAME of the setting that holds it.
 */
import { prisma } from "../../db/prisma.js";

const KIND_LABEL = { shared: "مشتركة", dedicated: "مستقلّة" } as const;
const STATUS_LABEL: Record<string, string> = {
  provisioning: "قيد التجهيز",
  active: "تعمل",
  draining: "يُنقل منها",
  retired: "متقاعدة",
};

/** Every environment, and how many stores each serves. */
export async function listDataCells() {
  const [cells, counts] = await Promise.all([
    prisma.dataCell.findMany({ orderBy: [{ kind: "desc" }, { code: "asc" }] }),
    prisma.storePlacement.groupBy({ by: ["cellId"], _count: { _all: true } }),
  ]);
  const stores = new Map(counts.map((row) => [row.cellId, row._count._all]));
  return {
    cells: cells.map((cell) => ({
      code: cell.code,
      kind: cell.kind,
      kindLabel: KIND_LABEL[cell.kind as keyof typeof KIND_LABEL] ?? cell.kind,
      status: cell.status,
      statusLabel: STATUS_LABEL[cell.status] ?? cell.status,
      connectionSetting: cell.connectionEnv,
      region: cell.region,
      note: cell.note,
      stores: stores.get(cell.id) ?? 0,
    })),
  };
}
