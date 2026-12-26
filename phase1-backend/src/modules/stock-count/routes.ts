/** ق-534 — the stock count, for whoever changes the stock. */
import type { Express, Request } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { sendWorkbook } from "../../http/large-uploads.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import {
  countLineParamsSchema,
  countLineSchema,
  countLinesQuerySchema,
  countParamsSchema,
  countReasonSchema,
  startCountSchema,
} from "../../http/schemas/stock-count.schema.js";
import { finishCount } from "./correct.js";
import { writeCountFile } from "./file.js";
import {
  countDifferences,
  countLines,
  everyCountedLine,
  writeCounted,
  writeReason,
} from "./lines.js";
import { cancelCount, countView, currentCount, startCount } from "./service.js";

const idOf = (request: Request) => parseOrThrow(countParamsSchema, request.params).countId;

export function registerStockCountRoutes(app: Express) {
  registerTheCount(app);
  registerItsLines(app);
  registerItsReport(app);
}

function registerTheCount(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/inventory/count",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "inventory.update");
      response.status(200).json({ count: await currentCount(store.id) });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/inventory/counts",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "inventory.update");
      const { categoryId } = parseOrThrow(startCountSchema, request.body ?? {});
      response.status(201).json({ count: await startCount(store.id, categoryId) });
    })
  );
  app.delete(
    "/merchant/stores/:storeSlug/inventory/counts/:countId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "inventory.update");
      await cancelCount(store.id, idOf(request));
      response.status(204).end();
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/inventory/counts/:countId/finish",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, actor } = await requireStoreActor(request, "inventory.update");
      response.status(200).json({ count: await finishCount(store.id, idOf(request), actor) });
    })
  );
}

function registerItsLines(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/inventory/counts/:countId/lines",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "inventory.update");
      const query = parseOrThrow(countLinesQuerySchema, request.query);
      const read = await countLines(store.id, idOf(request), query);
      response.status(200).json({ storeSlug: store.slug, ...read });
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/inventory/counts/:countId/lines/:variantId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "inventory.update");
      const line = parseOrThrow(countLineParamsSchema, request.params);
      const { counted } = parseOrThrow(countLineSchema, request.body ?? {});
      await writeCounted(store.id, line, counted);
      response.status(200).json({ count: await countView(store.id, line.countId) });
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/inventory/counts/:countId/lines/:variantId/reason",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "inventory.update");
      const line = parseOrThrow(countLineParamsSchema, request.params);
      const { reason } = parseOrThrow(countReasonSchema, request.body ?? {});
      await writeReason(store.id, line, reason);
      response.status(204).end();
    })
  );
}

function registerItsReport(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/inventory/counts/:countId/differences",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "inventory.update");
      const read = await countDifferences(store.id, idOf(request), request.query);
      response.status(200).json({ storeSlug: store.slug, ...read });
    })
  );
  app.get(
    "/merchant/stores/:storeSlug/inventory/counts/:countId/report.xlsx",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "inventory.update");
      const { id } = await countView(store.id, idOf(request));
      await sendWorkbook(response, `stock-count-${store.slug}`, (path) =>
        writeCountFile(everyCountedLine(store.id, id), path)
      );
    })
  );
}
