/**
 * ق-508 — Codiq's look is a chain of versions: publishing never edits a row, it adds the next one,
 * and bringing an earlier look back publishes it again. The highest version is what people see;
 * with none, the brand guide's own look is version 0.
 */
import { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import type { PlatformActor } from "../../auth/platform-permissions.js";
import { prisma } from "../../db/prisma.js";
import {
  platformActorLabelFor,
  recordPlatformAuditEvent,
} from "../../services/platform-audit.service.js";
import {
  DEFAULT_LOOK,
  unreadableColours,
  type IdentityLook,
} from "../../../../shared/platform/identity.js";
import { pictureBytes, storePicture, type StoredPicture } from "./pictures.js";
import type { IdentityPublishInput } from "./schema.js";

/** The owner sees this many past looks; older ones stay in the table. */
const HISTORY_SHOWN = 20;

type Pictures = { logo: StoredPicture | null; icon: StoredPicture | null };
export type Identity = IdentityLook & Pictures & { version: number };

const SELECT = {
  version: true,
  accent: true,
  live: true,
  font: true,
  buttons: true,
  logo: true,
  icon: true,
} as const;
type Row = Prisma.PlatformIdentityVersionGetPayload<{ select: typeof SELECT }>;

const FIRST: Identity = { version: 0, ...DEFAULT_LOOK, logo: null, icon: null };

/** The CHECKs of the table hold what the casts say. */
const fromRow = (row: Row | null): Identity =>
  row
    ? {
        ...row,
        font: row.font as IdentityLook["font"],
        buttons: row.buttons as IdentityLook["buttons"],
        logo: row.logo as StoredPicture | null,
        icon: row.icon as StoredPicture | null,
      }
    : FIRST;

export async function currentIdentity(db: Prisma.TransactionClient = prisma): Promise<Identity> {
  const row = await db.platformIdentityVersion.findFirst({
    orderBy: { version: "desc" },
    select: SELECT,
  });
  return fromRow(row);
}

/** The address that serves an uploaded picture; it carries its version, so it never goes stale. */
export const pictureUrl = (picture: StoredPicture) =>
  `/api/public/brand/logo/${encodeURIComponent(picture.objectKey)}`;

const pictureView = (picture: StoredPicture | null) =>
  picture && {
    url: pictureUrl(picture),
    contentType: picture.contentType,
    version: picture.version,
    width: picture.width,
  };

const view = (identity: Identity) => ({
  ...identity,
  logo: pictureView(identity.logo),
  icon: pictureView(identity.icon),
});

/** What every page reads: the logo alone, since the page's head already carries the rest. */
export async function publicBrand() {
  return { logo: pictureView((await currentIdentity()).logo) };
}

/** The bytes of a picture in use now, and of no other key in the bucket. */
export async function servedPicture(objectKey: string) {
  const { logo, icon } = await currentIdentity();
  const picture = [logo, icon].find((one) => one?.objectKey === objectKey);
  if (!picture) throw new HttpError(404, "RESOURCE_NOT_FOUND", "الشعار غير موجود.");
  return pictureBytes(picture);
}

/** Every picture a version points to: any version can be brought back, so all are kept. */
export async function identityPictureKeys() {
  const rows = await prisma.platformIdentityVersion.findMany({
    select: { logo: true, icon: true },
  });
  const pictures = rows.flatMap(({ logo, icon }) => [logo, icon] as (StoredPicture | null)[]);
  return pictures.flatMap((picture) => (picture ? [picture.objectKey] : []));
}

export async function identityAdmin() {
  const rows = await prisma.platformIdentityVersion.findMany({
    orderBy: { version: "desc" },
    take: HISTORY_SHOWN,
    select: { ...SELECT, authorLabel: true, createdAt: true },
  });
  return {
    current: view(fromRow(rows[0] ?? null)),
    versions: rows.map(({ authorLabel, createdAt, logo, icon, ...look }) => ({
      ...look,
      ownLogo: logo !== null,
      ownIcon: icon !== null,
      authorLabel,
      publishedAt: createdAt.toISOString(),
    })),
  };
}

const json = (picture: StoredPicture | null) => (picture ? { ...picture } : Prisma.DbNull);

/** Adds the version after the current one; `make` says what it holds. */
async function publish(
  actor: PlatformActor,
  make: (current: Identity, tx: Prisma.TransactionClient) => Promise<Omit<Identity, "version">>
) {
  try {
    const published = await prisma.$transaction(async (tx) => {
      const current = await currentIdentity(tx);
      const { logo, icon, accent, live, font, buttons } = await make(current, tx);
      if (unreadableColours({ accent, live }).length > 0)
        throw new HttpError(
          422,
          "IDENTITY_UNREADABLE",
          "الكلام لا يُقرأ على هذا اللون. عدّله قبل النشر."
        );
      const row = await tx.platformIdentityVersion.create({
        data: {
          version: current.version + 1,
          ...{ accent, live, font, buttons },
          logo: json(logo),
          icon: json(icon),
          authorLabel: await platformActorLabelFor(tx, actor),
        },
        select: SELECT,
      });
      await recordPlatformAuditEvent(tx, {
        entityType: "brand",
        entityLabel: `الهوية البصرية — النسخة ${row.version}`,
        action: "setting_changed",
        actor,
        metadata: { version: row.version, accent, live, font, buttons },
      });
      return fromRow(row);
    });
    return { current: view(published) };
  } catch (error) {
    // Two publishes at once: the second lost the race for the version number.
    if ((error as { code?: string }).code === "P2002")
      throw new HttpError(409, "IDENTITY_VERSION_CONFLICT", "نُشرت هوية أحدث للتوّ، أعد التحميل");
    throw error;
  }
}

type Files = Partial<Record<keyof Pictures, Express.Multer.File>>;

export async function publishIdentity(
  actor: PlatformActor,
  input: IdentityPublishInput,
  files: Files,
  now: Date
) {
  const { logo, icon, ...look } = input;
  // Stored before the transaction: a file nothing points at is bytes, not a lie.
  const stored = {
    logo: files.logo && (await storePicture("logo", files.logo, now)),
    icon: files.icon && (await storePicture("icon", files.icon, now)),
  };
  return publish(actor, async (current) => ({
    ...current,
    ...look,
    logo: stored.logo ?? (logo ? null : current.logo),
    icon: stored.icon ?? (icon ? null : current.icon),
  }));
}

/** Brings an earlier look back, as a new version. 0 is the brand guide's own. */
export async function restoreIdentity(actor: PlatformActor, version: number) {
  return publish(actor, async (_current, tx) => {
    if (version === 0) return FIRST;
    const row = await tx.platformIdentityVersion.findUnique({
      where: { version },
      select: SELECT,
    });
    if (!row) throw new HttpError(404, "IDENTITY_VERSION_NOT_FOUND", "هذه النسخة غير موجودة");
    return fromRow(row);
  });
}
