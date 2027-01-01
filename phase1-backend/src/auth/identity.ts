// D-36 (ق-244): the NATIVE bcrypt. `bcryptjs` ran the same algorithm in pure
// JavaScript, on the event loop — a cost-12 compare was ~300 ms during which
// this one process served nobody. The native build hashes on libuv's
// threadpool: same `$2b$` format, same cost, and the loop keeps turning. The
// package ships prebuilt binaries (linux-x64 glibc/musl, win32, darwin) that
// `node-gyp-build` picks at runtime, so nothing compiles on deploy and no
// install script needs approving under pnpm 10. `password-hash.unit.mjs` pins a
// hash minted by bcryptjs on the day of the swap: every stored password must
// still open.
import bcrypt from "bcrypt";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { prisma } from "../db/prisma.js";
import { HttpError } from "./auth.errors.js";
import { assertPasswordAcceptable } from "./password-policy.js";
import { IDENTITY_LABELS, identityBoundaryMessage } from "./redirects.js";
import { buildKeys } from "./keys.js";
import { setLogContext } from "../logging/context.js";

/** Derived ONCE per process: the root secret cannot change while it lives. */
const KEYS = buildKeys(config.sessionJwtSecret, config.sessionJwtSecretPrevious);
/** ق-574: what Cloudflare's clock signs its call with (jobs/tick.ts). */
export const clockKey = KEYS.clock.signing;
import type { IdentityKind } from "./redirects.js";
import { logger } from "../logging/logger.js";

export interface SessionClaims {
  identityKind: IdentityKind;
  subjectId: string;
  sessionId: string;
  storeId?: string;
  membershipId?: string;
  /** Phase 32 (ق-276): a staff session bound to the MERCHANT's team instead of one store's. */
  merchantMembershipId?: string;
}

/** One sentence for every session that cannot be used: sign in again. */
const RELOGIN = "انتهت الجلسة — سجّل الدخول من جديد.";

/** RFC 5321: the longest address there is. */
const EMAIL_MAX_LENGTH = 254;

export function normalizeEmail(value: unknown): string {
  if (typeof value !== "string") throw new HttpError(400, "INVALID_EMAIL", "البريد مطلوب.");
  const email = value.trim().toLowerCase();
  if (email.length > EMAIL_MAX_LENGTH || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, "INVALID_EMAIL", "صيغة البريد الإلكتروني غير صحيحة.");
  }
  return email;
}

export function normalizeOptionalEmail(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  return normalizeEmail(value);
}

// The contact normalisers moved to contact-normalize.ts (phase 32, file size); every caller still
// imports them from here.
export {
  normalizePhone,
  toE164,
  IRAQI_MOBILE_E164,
  normalizeIraqiMobile,
  normalizeOwnerName,
} from "./contact-normalize.js";

/**
 * Still the ONE place a password becomes a hash, so the policy is applied by
 * being unavoidable rather than by being remembered. The rule itself moved to
 * `password-policy.ts` — the floor is now 8 (the owner's decision) plus a
 * refusal of the passwords people actually pick, which is the half that does
 * the work. See that file for why that is stricter than what it replaced.
 */
/**
 * ASVS 5.0 V6.2.8 — the password is verified EXACTLY as received.
 *
 * bcrypt reads only the first 72 BYTES of its input and ignores the rest
 * without error. Passwords up to 200 characters are accepted and an Arabic
 * letter is two bytes, so two different passwords sharing their first 36 Arabic
 * letters used to open the same account (measured 2026-11-20).
 *
 * A password of more than 72 bytes is therefore hashed as bcrypt(base64(
 * scrypt(password))) — 44 bytes, every byte of the password counts, no NUL
 * byte for bcrypt to stop at — and stored with the `v2$` prefix. scrypt only
 * shortens: each account's own salt, and the cost, are bcrypt's. A password of
 * 72 bytes or fewer, which bcrypt never truncates, keeps the plain bcrypt format
 * byte for byte: the previous build reads it, so rolling a deploy back locks
 * nobody out (`password:hash` holds that), and the change touches only the
 * accounts that were exposed.
 *
 * There is deliberately NO re-hash at sign-in. For an old hash of a long
 * password the compare that just succeeded was itself truncated — the string
 * typed may share only the first 72 bytes with the real one — so writing a new
 * hash from it could hand the account to whoever typed it. Those few accounts
 * become exact when their owners next change the password.
 */
const PASSWORD_HASH_V2 = "v2$";
const BCRYPT_MAX_BYTES = 72;

const SHORTENED = { salt: "codiq.password.v2", bytes: 32, cost: { N: 2 ** 12, r: 8, p: 1 } };

function shortened(password: string): Promise<string> {
  const { salt, bytes, cost } = SHORTENED;
  return new Promise((resolve, reject) =>
    crypto.scrypt(password, salt, bytes, cost, (error, key) =>
      error ? reject(error) : resolve(key.toString("base64"))
    )
  );
}

export async function createPasswordHash(password: unknown): Promise<string> {
  const accepted = assertPasswordAcceptable(password);
  if (Buffer.byteLength(accepted, "utf8") <= BCRYPT_MAX_BYTES) return bcrypt.hash(accepted, 12);
  return PASSWORD_HASH_V2 + (await bcrypt.hash(await shortened(accepted), 12));
}

export async function verifyPassword(password: unknown, passwordHash: string): Promise<boolean> {
  if (typeof password !== "string") return false;
  if (passwordHash.startsWith(PASSWORD_HASH_V2)) {
    const short = await shortened(password);
    return bcrypt.compare(short, passwordHash.slice(PASSWORD_HASH_V2.length));
  }
  return bcrypt.compare(password, passwordHash);
}

/**
 * A real bcrypt-12 hash of a value nobody holds — the constant-work partner of
 * `verifyPassword`, and the ONE definition of it on the platform (19-د).
 *
 * WHY A DUMMY COMPARE IS NOT CEREMONY. A cost-12 compare takes ~250–500 ms
 * whichever library runs it (D-36 moved the work off the event loop; it did not
 * make it faster, and must not — the cost IS the defence). A door written as
 * `if (!row || !(await verifyPassword(...)))` short-circuits on `!row` and never
 * pays it, so «no such account» answers in ~20 ms and «wrong password» in
 * ~800 ms. That is not a statistical edge needing thousands of samples: ONE
 * request separates the two. On a platform whose merchants are identified by
 * phone number, and whose storefront login is public, the clock answers
 * «does this Iraqi mobile number shop at this named merchant?» for free.
 *
 * HOW TO USE IT. Run the compare UNCONDITIONALLY, before any branch:
 *
 *     const passwordOk = await verifyPassword(input.password, row?.passwordHash ?? ABSENT_IDENTITY_HASH);
 *     if (!row || !row.isActive || !passwordOk) throw new HttpError(401, …);
 *
 * The order matters as much as the compare. Putting `!row.isActive` or
 * `deletedAt !== null` ahead of the compare inside the same `||` chain restores
 * the oracle for disabled and removed accounts — the status code would say one
 * thing while the clock separated «live account, wrong password» from every
 * other state. Every door on this platform uses the shape above for that reason.
 */
export const ABSENT_IDENTITY_HASH = "$2b$12$C6UzMDM.H6dfI/f/IKcEe.7Gp3XW5rGN8pO1KcOxNrK5jP1Z2fZ2W";

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/**
 * Phase 19: `lastSeenAt` is stamped at birth so a brand-new session sorts to the
 * top of its owner's list immediately. The DEVICE is not captured here — it is
 * written by `touchSession` on the first authenticated request, which avoids
 * threading a header through nine call sites and keeps working as the same
 * person moves between browsers.
 */
/** Marketplace M4: thirty days. */
export const SHOPPER_SESSION_LIFETIME_SECONDS = 60 * 60 * 24 * 30;

export async function createTypedSession(
  identityKind: IdentityKind,
  subjectId: string,
  storeId?: string,
  membershipId?: string,
  merchantMembershipId?: string
): Promise<string> {
  if (identityKind === "merchant" && !storeId) {
    throw new HttpError(500, "MISSING_MERCHANT_STORE_CONTEXT", RELOGIN);
  }
  if (identityKind === "staff" && (!storeId || !membershipId === !merchantMembershipId)) {
    throw new HttpError(500, "MISSING_STAFF_MEMBERSHIP_CONTEXT", RELOGIN);
  }
  // A market shopper stays signed in on his phone for a month, as in any shopping
  // app; every dashboard identity keeps the short working-day session.
  const lifetimeSeconds =
    identityKind === "shopper" ? SHOPPER_SESSION_LIFETIME_SECONDS : config.sessionLifetimeSeconds;
  const expiresAt = new Date(Date.now() + lifetimeSeconds * 1000);
  const sessionId = crypto.randomUUID();
  const claims: SessionClaims = {
    identityKind,
    subjectId,
    sessionId,
    ...(storeId ? { storeId } : {}),
    ...(membershipId ? { membershipId } : {}),
    ...(merchantMembershipId ? { merchantMembershipId } : {}),
  };
  // Signed with the CURRENT session key only — never with a key being retired.
  const accessToken = jwt.sign(claims, KEYS.session.signing, {
    algorithm: "HS256",
    expiresIn: lifetimeSeconds,
  });
  const tokenHash = sha256(accessToken);

  if (identityKind === "platform_owner") {
    await prisma.platformOwnerSession.create({
      data: {
        id: sessionId,
        platformOwnerId: subjectId,
        tokenHash,
        expiresAt,
        lastSeenAt: new Date(),
      },
    });
  } else if (identityKind === "merchant") {
    await prisma.merchantSession.create({
      data: {
        id: sessionId,
        merchantId: subjectId,
        storeId: storeId!,
        tokenHash,
        expiresAt,
        lastSeenAt: new Date(),
      },
    });
  } else if (identityKind === "staff") {
    await prisma.staffSession.create({
      data: {
        id: sessionId,
        staffId: subjectId,
        membershipId: membershipId ?? null,
        merchantMembershipId: merchantMembershipId ?? null,
        storeId: storeId!,
        tokenHash,
        expiresAt,
        lastSeenAt: new Date(),
      },
    });
  } else if (identityKind === "platform_staff") {
    // 19-ب: EXPLICIT, never the else-branch — a platform-staff session stored
    // in customer_sessions would verify, "work", and cross the boundary.
    await prisma.platformStaffSession.create({
      data: {
        id: sessionId,
        platformStaffId: subjectId,
        tokenHash,
        expiresAt,
        lastSeenAt: new Date(),
      },
    });
  } else if (identityKind === "shopper") {
    // Marketplace M4: EXPLICIT for the same reason as platform staff above.
    await prisma.shopperSession.create({
      data: { id: sessionId, shopperId: subjectId, tokenHash, expiresAt, lastSeenAt: new Date() },
    });
  } else {
    await prisma.customerSession.create({
      data: { id: sessionId, customerId: subjectId, tokenHash, expiresAt, lastSeenAt: new Date() },
    });
  }
  // ASVS 5.0 V16.3.1: every successful authentication (sign-in, second factor,
  // store switch) ends here, so it is logged here — once, with ids only.
  logger.info("auth.session_issued", { identityKind, subjectId, sessionId });
  return accessToken;
}

export function readSessionClaims(accessToken: string): SessionClaims {
  // Current key, then the one being retired, then the pre-derivation raw secret.
  // `algorithms` is pinned on EVERY attempt: leaving it off is what lets a token
  // claiming `alg: none` verify against nothing at all.
  for (const key of KEYS.session.verifying) {
    let claims: SessionClaims;
    try {
      claims = jwt.verify(accessToken, key, { algorithms: ["HS256"] }) as SessionClaims;
    } catch {
      // Try the next key. An expired token fails under all of them and lands on
      // the same error below, which is the answer it should get either way.
      continue;
    }
    // D-41 (phase 24-أ): the ONE choke point where the platform learns who is
    // acting. Every authenticated path reaches here — `verifyTypedSession`,
    // `verifyAnySession`, and the two permission modules that read the kind
    // directly — so recording the actor here puts it on every log line of the
    // request without threading a parameter through a single service. The token
    // is NEVER recorded; only the identity kind, the subject id, the store the
    // session is bound to and the session row id, which are exactly the columns
    // an audit of a money path needs. Deliberately OUTSIDE the try: a throw in
    // bookkeeping must never be read as a failed signature and cost a valid
    // session its request.
    setLogContext({
      actorKind: claims.identityKind,
      actorId: claims.subjectId,
      storeId: claims.storeId,
      sessionId: claims.sessionId,
    });
    return claims;
  }
  throw new HttpError(401, "INVALID_SESSION", RELOGIN);
}

/**
 * Phase 19: verifies a session WITHOUT demanding a particular identity kind.
 *
 * The session routes are the only place this is right: signing out is the same
 * act for every identity, and four copies of it would be four places to forget
 * a fix. Everywhere else must keep using `verifyTypedSession`, because "any
 * valid session" is precisely the check that lets a customer token reach a
 * merchant surface.
 */
export async function verifyAnySession(accessToken: string): Promise<SessionClaims> {
  const claims = readSessionClaims(accessToken);
  return verifyTypedSession(accessToken, claims.identityKind);
}

export async function verifyTypedSession(
  accessToken: string,
  expectedKind: IdentityKind
): Promise<SessionClaims> {
  const claims = readSessionClaims(accessToken);
  if (claims.identityKind !== expectedKind) {
    // PS-3: names the session he holds and the one this area wants. See
    // `identityBoundaryMessage` for why the old English sentence was a dead end.
    throw new HttpError(
      403,
      "IDENTITY_BOUNDARY_DENIED",
      identityBoundaryMessage(claims.identityKind, IDENTITY_LABELS[expectedKind])
    );
  }
  if (expectedKind === "merchant" && !claims.storeId) {
    throw new HttpError(401, "INVALID_SESSION", RELOGIN);
  }
  if (
    expectedKind === "staff" &&
    (!claims.storeId || !claims.membershipId === !claims.merchantMembershipId)
  ) {
    throw new HttpError(401, "INVALID_SESSION", RELOGIN);
  }

  const tokenHash = sha256(accessToken);
  const now = new Date();
  const isValid =
    expectedKind === "platform_owner"
      ? await prisma.platformOwnerSession.findFirst({
          where: {
            id: claims.sessionId,
            platformOwnerId: claims.subjectId,
            tokenHash,
            revokedAt: null,
            expiresAt: { gt: now },
          },
        })
      : expectedKind === "merchant"
        ? await prisma.merchantSession.findFirst({
            where: {
              id: claims.sessionId,
              merchantId: claims.subjectId,
              storeId: claims.storeId!,
              tokenHash,
              revokedAt: null,
              expiresAt: { gt: now },
            },
          })
        : expectedKind === "staff"
          ? await prisma.staffSession.findFirst({
              where: {
                id: claims.sessionId,
                staffId: claims.subjectId,
                // Exactly the binding the token names — a store session never answers for a
                // merchant-level claim, nor the reverse.
                membershipId: claims.membershipId ?? null,
                merchantMembershipId: claims.merchantMembershipId ?? null,
                storeId: claims.storeId!,
                tokenHash,
                revokedAt: null,
                expiresAt: { gt: now },
              },
            })
          : // 19-ب: EXPLICIT — falling through to customer_sessions would answer
            // "valid" for a row that does not exist in the right table.
            expectedKind === "platform_staff"
            ? await prisma.platformStaffSession.findFirst({
                where: {
                  id: claims.sessionId,
                  platformStaffId: claims.subjectId,
                  tokenHash,
                  revokedAt: null,
                  expiresAt: { gt: now },
                },
              })
            : expectedKind === "shopper"
              ? await prisma.shopperSession.findFirst({
                  where: {
                    id: claims.sessionId,
                    shopperId: claims.subjectId,
                    tokenHash,
                    revokedAt: null,
                    expiresAt: { gt: now },
                  },
                })
              : await prisma.customerSession.findFirst({
                  where: {
                    id: claims.sessionId,
                    customerId: claims.subjectId,
                    tokenHash,
                    revokedAt: null,
                    expiresAt: { gt: now },
                  },
                });

  if (!isValid) throw new HttpError(401, "INVALID_SESSION", RELOGIN);
  return claims;
}
