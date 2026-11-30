/**
 * ق-254 / ADR-007 — the one place that answers «which database serves this store».
 *
 * Today every store is placed in the shared cell, and this returns the platform's own client for
 * each of them: behaviour is unchanged. What changes is WHERE the answer comes from — the
 * `store_placements` row the control plane keeps, not an import that assumes one database. Store
 * code that reads its data through `dbForStore` keeps working, unchanged, the day its store is
 * moved to a dedicated cell (ADR-007 §5). The rest is moved over gradually; `tenant-routing.guard`
 * stops new code from coupling itself to the single database meanwhile.
 *
 * Secrets: a dedicated cell names the ENVIRONMENT VARIABLE holding its connection string
 * (`CODIQ_CELL_<NAME>_URL`); the string itself never enters the database, a log or a response.
 */
import { PrismaClient } from "@prisma/client";
import { HttpError } from "../auth/auth.errors.js";
import { prisma } from "./prisma.js";

type Placement = {
  storeId: string;
  state: "serving" | "read_only";
  cell: { id: string; code: string; kind: "shared" | "dedicated"; status: string };
  connectionEnv: string | null;
};

/** Placements change only by an explicit move; a short cache keeps the lookup off the hot path. */
const PLACEMENT_TTL_MS = 10_000;
const placements = new Map<string, { value: Placement; expiresAt: number }>();
const cellClients = new Map<string, { url: string; client: PrismaClient }>();

/** The cell serving a store — from the control plane, never assumed. */
export async function placementOf(storeId: string, now = Date.now()): Promise<Placement> {
  const cached = placements.get(storeId);
  if (cached && cached.expiresAt > now) return cached.value;
  const row = await prisma.storePlacement.findUnique({
    where: { storeId },
    select: {
      state: true,
      cell: { select: { id: true, code: true, kind: true, status: true, connectionEnv: true } },
    },
  });
  if (!row) throw new HttpError(404, "STORE_NOT_FOUND", "المتجر غير موجود.");
  const value: Placement = {
    storeId,
    state: row.state as Placement["state"],
    cell: {
      id: row.cell.id,
      code: row.cell.code,
      kind: row.cell.kind as Placement["cell"]["kind"],
      status: row.cell.status,
    },
    connectionEnv: row.cell.connectionEnv,
  };
  placements.set(storeId, { value, expiresAt: now + PLACEMENT_TTL_MS });
  return value;
}

/** A move (or a test) changed a placement: the next lookup reads the row again. */
export function forgetPlacement(storeId?: string): void {
  if (storeId) placements.delete(storeId);
  else placements.clear();
}

function clientForCell(placement: Placement): PrismaClient {
  if (placement.cell.kind === "shared") return prisma;
  const name = placement.connectionEnv ?? "";
  const url = process.env[name]?.trim();
  if (!url)
    // The environment the store lives in is configured but unreachable from this deployment.
    // Never fall back to the shared database: that would serve — or write — the wrong copy.
    throw new HttpError(
      503,
      "STORE_ENVIRONMENT_UNAVAILABLE",
      "بيئة هذا المتجر غير متاحة الآن. حاول بعد قليل."
    );
  const known = cellClients.get(placement.cell.id);
  if (known && known.url === url) return known.client;
  const client = new PrismaClient({ datasourceUrl: url });
  cellClients.set(placement.cell.id, { url, client });
  if (known) void known.client.$disconnect().catch(() => undefined);
  return client;
}

/** The client that READS this store's data, wherever the store lives. */
export async function dbForStore(storeId: string): Promise<PrismaClient> {
  return clientForCell(await placementOf(storeId));
}

/**
 * The client that WRITES this store's data. While a move copies the store (`read_only`), writes
 * are refused rather than landing in a copy that is about to be left behind (ADR-007 §6).
 */
export async function dbForStoreWrite(storeId: string): Promise<PrismaClient> {
  const placement = await placementOf(storeId);
  if (placement.state === "read_only")
    throw new HttpError(
      503,
      "STORE_TEMPORARILY_READ_ONLY",
      "المتجر في صيانة قصيرة ولا يقبل التعديل الآن. حاول بعد قليل."
    );
  return clientForCell(placement);
}
