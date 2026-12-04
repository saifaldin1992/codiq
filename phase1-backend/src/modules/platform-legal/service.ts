/**
 * The platform's legal pages. Each kind is a chain of versions: publishing never edits a row,
 * it adds the next version, so what a shopper agreed to on a given day stays readable. With
 * no version yet the built-in default (./defaults) is served as version 0.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../auth/auth.errors.js";
import type { PlatformActor } from "../../auth/platform-permissions.js";
import {
  platformActorLabelFor,
  recordPlatformAuditEvent,
} from "../../services/platform-audit.service.js";
import { DEFAULT_TERMS } from "./defaults/terms.js";
import { DEFAULT_PRIVACY } from "./defaults/privacy.js";
import { DEFAULT_MERCHANT_TERMS } from "./defaults/merchant-terms.js";
import { LEGAL_KINDS, type LegalKind, type LegalPublishInput } from "./schema.js";

const DEFAULTS: Record<LegalKind, { title: string; body: string }> = {
  terms: DEFAULT_TERMS,
  privacy: DEFAULT_PRIVACY,
  merchant_terms: DEFAULT_MERCHANT_TERMS,
};

/** The owner sees this many past versions of each page; older ones stay in the table. */
const HISTORY_SHOWN = 20;

const DOC_SELECT = {
  id: true,
  version: true,
  title: true,
  body: true,
  authorLabel: true,
  createdAt: true,
} as const;

type LegalView = {
  kind: LegalKind;
  version: number;
  title: string;
  body: string;
  isDefault: boolean;
  publishedAt: string | null;
};

function defaultView(kind: LegalKind): LegalView {
  return { kind, version: 0, ...DEFAULTS[kind], isDefault: true, publishedAt: null };
}

function rowView(
  kind: LegalKind,
  row: { version: number; title: string; body: string; createdAt: Date }
): LegalView {
  const { version, title, body, createdAt } = row;
  return { kind, version, title, body, isDefault: false, publishedAt: createdAt.toISOString() };
}

/** The page anyone reads: the latest version, a named one, or the default before the first. */
export async function publicLegalDocument(kind: LegalKind, version?: number): Promise<LegalView> {
  const row = await prisma.legalDocument.findFirst({
    where: version ? { kind, version } : { kind },
    orderBy: { version: "desc" },
    select: DOC_SELECT,
  });
  if (row) return rowView(kind, row);
  if (version) throw new HttpError(404, "LEGAL_VERSION_NOT_FOUND", "هذه النسخة غير موجودة");
  return defaultView(kind);
}

/** The owner's editor: every kind with its current text and its recent versions. */
export async function legalAdmin() {
  const documents = await Promise.all(
    LEGAL_KINDS.map(async (kind) => {
      const rows = await prisma.legalDocument.findMany({
        where: { kind },
        orderBy: { version: "desc" },
        take: HISTORY_SHOWN,
        select: DOC_SELECT,
      });
      return {
        current: rows[0] ? rowView(kind, rows[0]) : defaultView(kind),
        defaultText: DEFAULTS[kind],
        versions: rows.map(({ id, version, title, authorLabel, createdAt }) => ({
          id,
          version,
          title,
          authorLabel,
          publishedAt: createdAt.toISOString(),
        })),
      };
    })
  );
  return { documents };
}

async function nextVersion(tx: Prisma.TransactionClient, kind: LegalKind) {
  const latest = await tx.legalDocument.findFirst({
    where: { kind },
    orderBy: { version: "desc" },
    select: { version: true },
  });
  return (latest?.version ?? 0) + 1;
}

/** Publishes the next version of one page and writes it to the platform audit log. */
export async function publishLegalDocument(
  kind: LegalKind,
  input: LegalPublishInput,
  actor: PlatformActor
): Promise<LegalView> {
  try {
    return await prisma.$transaction(async (tx) => {
      const row = await tx.legalDocument.create({
        data: {
          kind,
          version: await nextVersion(tx, kind),
          title: input.title,
          body: input.body,
          authorLabel: await platformActorLabelFor(tx, actor),
        },
        select: DOC_SELECT,
      });
      await recordPlatformAuditEvent(tx, {
        entityType: "legal_document",
        entityId: row.id,
        entityLabel: `${row.title} — النسخة ${row.version}`,
        action: "legal_document_published",
        actor,
        metadata: { kind, version: row.version, length: row.body.length },
      });
      return rowView(kind, row);
    });
  } catch (error) {
    // Two saves of the same page at once: the second lost the race for the version number.
    if ((error as { code?: string }).code === "P2002")
      throw new HttpError(409, "LEGAL_VERSION_CONFLICT", "حُفظت نسخة أحدث للتوّ، أعد التحميل");
    throw error;
  }
}
