/**
 * Phase 19-أ (ق-123), generalised for ح-1 — enrolling, using and removing an
 * OPTIONAL second factor with recovery codes. The platform owner and, since the
 * ideas study, the merchant hold one; each is an `AccountTotpStore` over its own
 * table, and everything below is shared. (Platform staff have a MANDATORY factor
 * with no recovery codes — `platform-staff-totp.service.ts`, a different policy.)
 *
 * ENROLMENT IS TWO STEPS, AND THAT IS THE WHOLE POINT. `begin` generates a secret
 * and hands back the QR URI but enables NOTHING; `confirm` requires a working
 * code from the app before the factor goes live. One step would let a person
 * scan a blurry QR, miss it, and lock himself out with a secret no phone holds.
 *
 * The pending secret is written to the same column the live one uses, with
 * `totpEnabledAt` still null — which is exactly what the CHECK constraint
 * permits and forbids the reverse of: enabled with no secret is unreachable.
 *
 * A RECOVERY CODE IS A PASSWORD. It is the one thing that gets past the factor,
 * so it is bcrypt-hashed, single-use, and shown exactly once.
 */
import crypto from "node:crypto";
import { HttpError } from "../auth/auth.errors.js";
import { createPasswordHash, verifyPassword } from "../auth/identity.js";
import { generateTotpSecret, totpEnrolmentUri, verifyTotp } from "../auth/totp.js";
import { openSecret, sealSecret, type SecretPurpose } from "../auth/secret-box.js";
import { mailAccountNotice } from "./account-notice.js";
import { countedSecondFactor } from "./second-factor-attempts.js";
import { proveOwnPassword } from "./own-password.js";
import { toAsciiDigits } from "../../../shared/text/digits.js";

interface TotpAccountRow {
  email: string;
  passwordHash: string;
  totpSecret: string | null;
  totpEnabledAt: Date | null;
  totpLastStep: bigint | null;
}

/** One account table and its recovery-code table, as the shared logic needs them. */
interface AccountTotpStore {
  /** The AEAD label for this table's secret — a ciphertext pasted across tables fails. */
  purpose: SecretPurpose;
  /** The rate-limit key prefix for the password re-check that turns the factor off. */
  kind: string;
  find(id: string): Promise<TotpAccountRow | null>;
  saveSecret(id: string, sealed: string): Promise<void>;
  unusedCodes(id: string): Promise<{ id: string; codeHash: string }[]>;
  /** Replaces every recovery code and switches the factor on, in one transaction. */
  enable(id: string, codeHashes: string[], at: Date, step: bigint): Promise<void>;
  /** Removes the secret and every recovery code, in one transaction. */
  disable(id: string): Promise<void>;
  /** Moves `totpLastStep` to `step` only if it is behind; the count says whether it moved. */
  spendStep(id: string, step: bigint): Promise<number>;
  spendCode(codeId: string, at: Date): Promise<number>;
}

/** What every store's `find` selects. */
export const TOTP_ROW_SELECT = {
  email: true,
  passwordHash: true,
  totpSecret: true,
  totpEnabledAt: true,
  totpLastStep: true,
} as const;
/** The columns that, together, mean «no factor». */
export const TOTP_CLEARED = { totpSecret: null, totpEnabledAt: null, totpLastStep: null };
/** The step only moves forward: the condition that makes an app code single-use. */
export const stepIsBehind = (step: bigint) => ({
  OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }],
});

const RECOVERY_CODE_COUNT = 10;

/**
 * Crockford-ish base32 without I, L, O, U — a person reads these off a screen
 * and types them under stress, and those four are the ones he will get wrong.
 */
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789";

/**
 * THREE blocks of five: 30^15 against 30^10 is roughly 73 bits against 49, and
 * this is the one secret that walks straight past the second factor. Five more
 * characters typed once, in the worst moment of the year, is not a cost worth
 * optimising away.
 */
function newRecoveryCode(): string {
  const pick = () => CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]!;
  const block = () => Array.from({ length: 5 }, pick).join("");
  return `${block()}-${block()}-${block()}`;
}

/** Normalised before hashing AND before comparing, so case and dashes never matter. */
function normaliseRecoveryCode(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return toAsciiDigits(raw)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

interface TotpStatus {
  enabled: boolean;
  enabledAt: Date | null;
  /** How many recovery codes remain unspent. Shown so nobody discovers zero at the worst moment. */
  recoveryCodesLeft: number;
}

type SecondFactorOutcome = { ok: true; usedRecoveryCode: boolean } | { ok: false };

async function accountOrThrow(store: AccountTotpStore, id: string) {
  const account = await store.find(id);
  if (!account) throw new HttpError(404, "RESOURCE_NOT_FOUND", "الحساب غير موجود.");
  return account;
}

async function status(store: AccountTotpStore, id: string): Promise<TotpStatus> {
  const [account, codes] = await Promise.all([accountOrThrow(store, id), store.unusedCodes(id)]);
  return {
    enabled: account.totpEnabledAt !== null,
    enabledAt: account.totpEnabledAt,
    recoveryCodesLeft: codes.length,
  };
}

/**
 * The current password, for turning the factor on or off (ق-417): a live session is what a borrowed
 * laptop already has.
 */
const provePassword = (
  store: AccountTotpStore,
  id: string,
  account: TotpAccountRow,
  password: unknown
) => proveOwnPassword({ kind: store.kind, id, passwordHash: account.passwordHash }, password);

/** Step one: a secret and a QR. Nothing is enabled yet. */
async function begin(
  store: AccountTotpStore,
  id: string,
  password: unknown
): Promise<{ secret: string; uri: string }> {
  const account = await accountOrThrow(store, id);
  if (account.totpEnabledAt) {
    // Re-enrolling silently would replace a working factor with an unproven one.
    throw new HttpError(
      409,
      "TOTP_ALREADY_ENABLED",
      "العامل الثاني مفعّل. عطّله أولاً إن أردت ربط تطبيق آخر."
    );
  }
  await provePassword(store, id, account, password);
  const secret = generateTotpSecret();
  await store.saveSecret(id, sealSecret(store.purpose, secret));
  return { secret, uri: totpEnrolmentUri(secret, account.email) };
}

/**
 * Step two: prove the app works, and only then switch the factor on. Returns the
 * recovery codes in the clear — the ONE time they are ever readable; they are
 * hashed before this returns, so neither a second request nor a dump has them.
 */
async function confirm(
  store: AccountTotpStore,
  id: string,
  code: unknown,
  now = new Date()
): Promise<{ recoveryCodes: string[] }> {
  const account = await store.find(id);
  if (!account?.totpSecret) throw new HttpError(409, "TOTP_NOT_STARTED", "ابدأ الربط أولاً.");
  if (account.totpEnabledAt)
    throw new HttpError(409, "TOTP_ALREADY_ENABLED", "العامل الثاني مفعّل بالفعل.");
  const check = verifyTotp(openSecret(store.purpose, account.totpSecret), code, { now });
  if (!check.ok)
    throw new HttpError(
      422,
      "INVALID_TOTP_CODE",
      "الرمز غير صحيح. تأكد أن وقت هاتفك مضبوط تلقائياً."
    );
  const codes = Array.from({ length: RECOVERY_CODE_COUNT }, newRecoveryCode);
  const hashes = await Promise.all(
    codes.map((value) => createPasswordHash(normaliseRecoveryCode(value)))
  );
  // Codes from an abandoned earlier enrolment go: they were minted against a
  // secret that is no longer the live one.
  await store.enable(id, hashes, now, BigInt(check.step!));
  await mailAccountNotice(account.email, "second_factor_on");
  return { recoveryCodes: codes };
}

/** Off, by the current password; the account's address is told. */
async function disable(store: AccountTotpStore, id: string, password: unknown): Promise<void> {
  const account = await accountOrThrow(store, id);
  if (!account.totpEnabledAt)
    throw new HttpError(409, "TOTP_NOT_ENABLED", "العامل الثاني غير مفعّل.");
  await provePassword(store, id, account, password);
  await store.disable(id);
  await mailAccountNotice(account.email, "second_factor_off");
}

/**
 * Checks a second factor at sign-in: an app code, or a recovery code. BOTH are
 * consumed on success — a factor that can be replayed only delays an attacker.
 * Each is spent in ONE conditional write: two sign-ins with the same code each
 * read «not used yet» and both passed (review batch 3, م-٢).
 */
async function verify(
  store: AccountTotpStore,
  id: string,
  code: unknown,
  now = new Date()
): Promise<SecondFactorOutcome> {
  const account = await store.find(id);
  if (!account?.totpEnabledAt || !account.totpSecret) return { ok: false };
  const check = verifyTotp(openSecret(store.purpose, account.totpSecret), code, {
    now,
    lastUsedStep: account.totpLastStep === null ? null : Number(account.totpLastStep),
  });
  if (check.ok) {
    const spent = await store.spendStep(id, BigInt(check.step!));
    return spent === 1 ? { ok: true, usedRecoveryCode: false } : { ok: false };
  }
  const attempt = normaliseRecoveryCode(code);
  if (attempt.length < 8) return { ok: false };
  // Every unused code is compared rather than looked up: each is salted, so
  // there is nothing to index by. The list is ten rows.
  for (const candidate of await store.unusedCodes(id)) {
    if (await verifyPassword(attempt, candidate.codeHash)) {
      const spent = await store.spendCode(candidate.id, now);
      return spent === 1 ? { ok: true, usedRecoveryCode: true } : { ok: false };
    }
  }
  return { ok: false };
}

export function accountTotp(store: AccountTotpStore) {
  return {
    status: (id: string) => status(store, id),
    begin: (id: string, password: unknown) => begin(store, id, password),
    confirm: (id: string, code: unknown, now?: Date) => confirm(store, id, code, now),
    disable: (id: string, password: unknown) => disable(store, id, password),
    verify: (id: string, code: unknown, now?: Date) => verify(store, id, code, now),
  };
}

/**
 * The second factor, for an account that turned it on (the owner; ح-1 the merchant).
 * `SECOND_FACTOR_REQUIRED` is a distinct code, deliberately: the client must know to
 * ASK for it rather than repeat «wrong password» at someone whose password was right
 * — it reveals nothing to an attacker, who supplied the correct password to get here.
 * A spent recovery code is said out loud: one spent silently is a count discovered
 * at zero, on the day it is needed.
 */
export async function secondFactorIfEnabled(
  account: { kind: string; id: string; email: string; totpEnabledAt: Date | null },
  code: unknown,
  verify: (id: string, code: unknown) => Promise<SecondFactorOutcome>
): Promise<{ usedRecoveryCode?: true }> {
  if (!account.totpEnabledAt) return {};
  if (code === undefined || code === null || code === "")
    throw new HttpError(401, "SECOND_FACTOR_REQUIRED", "أدخل رمز تطبيق المصادقة.");
  const factor = await countedSecondFactor(account, () => verify(account.id, code));
  if (!factor.ok)
    throw new HttpError(401, "INVALID_SECOND_FACTOR", "الرمز غير صحيح أو مستعمل مسبقاً.");
  return factor.usedRecoveryCode ? { usedRecoveryCode: true } : {};
}
