/**
 * ق-424 — who changed what the market shows. Every write behind `brand.manage` is a line in the
 * platform's log once it has succeeded, from the one place that lets it through
 * (`requirePlatformActor`), so a new content route is logged without being told to.
 *
 * Codiq's own look and the legal pages write their own line, inside their own transaction.
 */
import type { Request } from "express";
import type { PlatformActor } from "../auth/platform-permissions.js";
import { prisma } from "../db/prisma.js";
import { logger } from "../logging/logger.js";
import { UUID_PATTERN } from "./keyset-cursor.js";
import { recordPlatformAuditEvent } from "./platform-audit.service.js";

const LOGGED_BY_THEMSELVES = /^\/platform\/(look|legal)\b/;
const CONTENT: [prefix: string, label: string][] = [
  ["/platform/market/banners", "بانرات السوق"],
  ["/platform/market/collections", "مجموعات السوق"],
  ["/platform/market/malls", "مولات السوق"],
  ["/platform/market/home-sections", "أقسام رئيسيّة السوق"],
  ["/platform/market/categories", "تصنيفات السوق"],
  ["/platform/market/help", "مركز المساعدة"],
  ["/platform/market/campaigns", "حملات السوق"],
  ["/platform/market/deals", "عروض الحملات"],
  ["/platform/market/reels", "ريلز السوق"],
  ["/platform/brands", "الماركات"],
  ["/platform/testimonials", "آراء التجار"],
];

async function record(actor: PlatformActor, method: string, path: string) {
  const id = path.split("/").find((part) => UUID_PATTERN.test(part));
  await prisma.$transaction((tx) =>
    recordPlatformAuditEvent(tx, {
      entityType: "market_content",
      entityId: id ?? null,
      entityLabel: CONTENT.find(([prefix]) => path.startsWith(prefix))?.[1] ?? "محتوى المنصّة",
      action: "market_content_changed",
      actor,
      metadata: { method, path },
    })
  );
}

export function logContentChange(request: Request, actor: PlatformActor) {
  const { method, path, res: response } = request;
  if (method === "GET" || method === "HEAD" || LOGGED_BY_THEMSELVES.test(path)) return;
  response?.once("finish", () => {
    if (response.statusCode >= 400) return;
    void record(actor, method, path).catch((error) =>
      logger.error("audit.content_change_not_logged", { method, path, err: error })
    );
  });
}
