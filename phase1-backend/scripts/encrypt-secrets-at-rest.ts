/**
 * 19-د (D-40) — re-seal every secret that is still sitting in the clear.
 *
 * Runs immediately after `prisma migrate deploy` (see `phase1:db:migrate`),
 * because the migration beside it cannot do this itself: AES-256-GCM is an AEAD
 * mode and pgcrypto has none, so the re-encryption cannot be written as SQL
 * without dropping the authentication tag that is the whole point.
 *
 * IDEMPOTENT AND RE-RUNNABLE. A row that already carries an envelope is skipped,
 * which makes this the same tool a KEY ROTATION uses: declare the retiring key
 * as `CODIQ_ENCRYPTION_KEY_PREVIOUS`, set the new one as `CODIQ_ENCRYPTION_KEY`,
 * run this with `--reseal`, and every row moves onto the new key — read under
 * whichever key its `kid` names, written back under the current one.
 *
 * It reports counts and never a secret, so it is safe in a deploy log.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "../src/db/prisma.js";
import { codeFingerprints, openCode } from "../src/services/digital-codes.js";
import {
  isSealed,
  openSecret,
  sealSecret,
  secretBoxStatus,
  type StoredSecretPurpose,
} from "../src/auth/secret-box.js";

/**
 * `--reseal` also rewrites rows that are ALREADY sealed, moving them onto the
 * current key. Off by default: the deploy path should do the smallest correct
 * thing, and rewriting every envelope on every deploy is not it.
 */
const reseal = process.argv.includes("--reseal");

interface Outcome {
  column: string;
  sealed: number;
  resealed: number;
  alreadySealed: number;
  empty: number;
}

/**
 * A row is worth writing when it is plaintext, or when `--reseal` is on and the
 * envelope was written under a key that is not the current one.
 */
function nextValue(
  purpose: StoredSecretPurpose,
  stored: string,
  currentKeyId: string
): string | null {
  if (!isSealed(stored)) return sealSecret(purpose, stored);
  if (!reseal) return null;
  const keyId = stored.split(".")[1];
  if (keyId === currentKeyId) return null;
  // Opens under whichever declared key sealed it — that is what the kid is for —
  // and comes back out under the current one.
  return sealSecret(purpose, openSecret(purpose, stored));
}

interface Column {
  column: string;
  /** The next rows after `after`, by id. */
  load: (
    after: Prisma.UuidFilter,
    take: number
  ) => Promise<{ id: string; secret: string | null }[]>;
  /** Writes only over the value that was read: a secret changed meanwhile is already on the key. */
  save: (id: string, was: string, value: string) => Promise<unknown>;
}

const PAGE = 500;

/**
 * The columns of every purpose, and the type refuses a purpose without one.
 *
 * No `deletedAt: null` filter, deliberately: a soft-deleted row is still in the dump and its secret
 * is exactly as readable as a live one.
 */
const COLUMNS: Record<StoredSecretPurpose, Column | Column[]> = {
  "platform-owner-totp": {
    column: "platform_owners.totp_secret",
    load: async (id, take) =>
      (
        await prisma.platformOwner.findMany({
          where: { id, totpSecret: { not: null } },
          select: { id: true, totpSecret: true },
          orderBy: { id: "asc" },
          take,
        })
      ).map((row) => ({ id: row.id, secret: row.totpSecret })),
    save: (id, was, totpSecret) =>
      prisma.platformOwner.updateMany({ where: { id, totpSecret: was }, data: { totpSecret } }),
  },
  "platform-staff-totp": {
    column: "platform_staff.totp_secret",
    load: async (id, take) =>
      (
        await prisma.platformStaff.findMany({
          where: { id, totpSecret: { not: null } },
          select: { id: true, totpSecret: true },
          orderBy: { id: "asc" },
          take,
        })
      ).map((row) => ({ id: row.id, secret: row.totpSecret })),
    save: (id, was, totpSecret) =>
      prisma.platformStaff.updateMany({ where: { id, totpSecret: was }, data: { totpSecret } }),
  },
  "merchant-totp": {
    column: "merchants.totp_secret",
    load: async (id, take) =>
      (
        await prisma.merchant.findMany({
          where: { id, totpSecret: { not: null } },
          select: { id: true, totpSecret: true },
          orderBy: { id: "asc" },
          take,
        })
      ).map((row) => ({ id: row.id, secret: row.totpSecret })),
    save: (id, was, totpSecret) =>
      prisma.merchant.updateMany({ where: { id, totpSecret: was }, data: { totpSecret } }),
  },
  "notification-api-key": {
    column: "notification_settings.api_key",
    load: async (id, take) =>
      (
        await prisma.notificationSettings.findMany({
          where: { id, apiKey: { not: null } },
          select: { id: true, apiKey: true },
          orderBy: { id: "asc" },
          take,
        })
      ).map((row) => ({ id: row.id, secret: row.apiKey })),
    save: (id, was, apiKey) =>
      prisma.notificationSettings.updateMany({ where: { id, apiKey: was }, data: { apiKey } }),
  },
  "webhook-signing-secret": {
    column: "store_webhooks.secret_sealed",
    load: async (id, take) =>
      (
        await prisma.storeWebhook.findMany({
          where: { id },
          select: { id: true, secretSealed: true },
          orderBy: { id: "asc" },
          take,
        })
      ).map((row) => ({ id: row.id, secret: row.secretSealed })),
    save: (id, was, secretSealed) =>
      prisma.storeWebhook.updateMany({ where: { id, secretSealed: was }, data: { secretSealed } }),
  },
  "meta-purchases-key": {
    column: "store_marketing_settings.meta_key_sealed",
    load: async (id, take) =>
      (
        await prisma.storeMarketingSettings.findMany({
          where: { id, metaKeySealed: { not: null } },
          select: { id: true, metaKeySealed: true },
          orderBy: { id: "asc" },
          take,
        })
      ).map((row) => ({ id: row.id, secret: row.metaKeySealed })),
    save: (id, was, metaKeySealed) =>
      prisma.storeMarketingSettings.updateMany({
        where: { id, metaKeySealed: was },
        data: { metaKeySealed },
      }),
  },
  // ق-426: a code is known by its fingerprint, which moves to the new key with it.
  "digital-code": [
    {
      column: "digital_codes.code",
      load: async (id, take) =>
        (
          await prisma.digitalCode.findMany({
            where: { id },
            select: { id: true, code: true },
            orderBy: { id: "asc" },
            take,
          })
        ).map((row) => ({ id: row.id, secret: row.code })),
      save: async (id, was, code) => {
        const row = await prisma.digitalCode.findUnique({
          where: { id },
          select: { productId: true },
        });
        if (!row) return; // removed by the merchant meanwhile
        const [codeKey] = codeFingerprints(row.productId, openCode(code));
        await prisma.digitalCode.updateMany({ where: { id, code: was }, data: { code, codeKey } });
      },
    },
    {
      column: "digital_deliveries.payload",
      load: async (id, take) =>
        (
          await prisma.digitalDelivery.findMany({
            where: { id, kind: "code" },
            select: { id: true, payload: true },
            orderBy: { id: "asc" },
            take,
          })
        ).map((row) => ({ id: row.id, secret: row.payload })),
      save: (id, was, payload) =>
        prisma.digitalDelivery.updateMany({ where: { id, payload: was }, data: { payload } }),
    },
  ],
};

const FIRST = "00000000-0000-0000-0000-000000000000";

async function sealColumn(purpose: StoredSecretPurpose, source: Column): Promise<Outcome> {
  const { keyId } = secretBoxStatus();
  const { column } = source;
  const outcome: Outcome = { column, sealed: 0, resealed: 0, alreadySealed: 0, empty: 0 };
  for (let after = FIRST; ;) {
    const rows = await source.load({ gt: after }, PAGE);
    for (const { id, secret } of rows) {
      if (!secret) {
        outcome.empty += 1;
        continue;
      }
      const next = nextValue(purpose, secret, keyId);
      if (!next) {
        outcome.alreadySealed += 1;
        continue;
      }
      await source.save(id, secret, next);
      if (isSealed(secret)) outcome.resealed += 1;
      else outcome.sealed += 1;
    }
    if (rows.length < PAGE) return outcome;
    after = rows[rows.length - 1].id;
  }
}

async function main() {
  const status = secretBoxStatus();
  if (status.developmentFallback) {
    // Sealing rows under the PUBLIC development key would be worse than leaving
    // them in the clear: the column would look encrypted and would not be. This
    // is the one case that exits quietly rather than failing — `phase1:db:migrate`
    // runs this script, and a developer with an empty database must still be
    // able to migrate. Every deployed environment has the key or never booted.
    console.warn(
      "[secrets:encrypt] CODIQ_ENCRYPTION_KEY is unset and NODE_ENV is development — no row touched. Sealing under the public development key would only look like encryption."
    );
    return;
  }

  const outcomes: Outcome[] = [];
  for (const [purpose, sources] of Object.entries(COLUMNS))
    for (const source of [sources].flat())
      outcomes.push(await sealColumn(purpose as StoredSecretPurpose, source));

  console.log(
    JSON.stringify(
      {
        secretsAtRest: {
          cipher: status.cipher,
          format: status.format,
          keyId: status.keyId,
          previousKeyId: status.previousKeyId,
          mode: reseal ? "reseal (rotation)" : "seal (deploy)",
          columns: outcomes,
        },
      },
      null,
      2
    )
  );
  const plaintextLeft = outcomes.reduce((total, outcome) => total + outcome.sealed, 0);
  console.log(`secrets:encrypt OK — ${plaintextLeft} secret(s) taken out of the clear`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    await prisma.$disconnect();
    console.error(error);
    process.exit(1);
  });
