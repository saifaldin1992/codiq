/**
 * ق-554 — what filling the staging site asks before it writes one row: which database this is,
 * which site it belongs to, and the passwords. Production answers none of the first two, so it is
 * refused with nothing written; no password is ever in this repository.
 */
import { assertPasswordAcceptable } from "../../src/auth/password-policy.js";
import { databaseIdentity, resolveCodiqDatabaseUrl } from "../../src/db/database-url.js";

export interface StagingSettings {
  /** Opens every made-up merchant, employee and customer. */
  password: string;
  /** Opens the owner's panel; null when the owner's account is made another way. */
  owner: { email: string; password: string } | null;
}

/** The names of these accounts are public, so their password is asked to be longer than most. */
const PASSWORD_LENGTH = 12;

function assertStagingSite(address: string | undefined) {
  const host = address && URL.canParse(address) ? new URL(address).hostname : "";
  if (host.startsWith("staging.") || host === "localhost" || host === "127.0.0.1") return;
  throw new Error(
    `مرفوض: CODIQ_PUBLIC_BASE_URL هو «${address || "فارغ"}»، وهذا الأمر للموقع التجريبي وحده (عنوان يبدأ بـ staging).`
  );
}

/**
 * Every Neon database here is called `neondb`, so one is known by its host and its name together,
 * written «host/name», with `-pooler` or without. Neither is ever said back: the log is public.
 */
function assertStagingDatabase(environment: NodeJS.ProcessEnv) {
  const named = environment.CODIQ_STAGING_DATABASE?.trim();
  if (!named)
    throw new Error(
      "مرفوض: اكتب في السرّ CODIQ_STAGING_DATABASE قاعدة الموقع التجريبي: المضيف ثم / ثم اسمها."
    );
  const address = named.includes("://") ? named : `postgresql://${named}`;
  const reached = databaseIdentity(resolveCodiqDatabaseUrl(environment));
  if (!URL.canParse(address) || databaseIdentity(address) !== reached)
    throw new Error(
      "مرفوض: الاتصال يصل إلى قاعدة غير القاعدة التجريبيّة المكتوبة في CODIQ_STAGING_DATABASE."
    );
}

function passwordFrom(environment: NodeJS.ProcessEnv, name: string): string {
  const password = environment[name] ?? "";
  if (password.length < PASSWORD_LENGTH)
    throw new Error(
      `مرفوض: ${name} فارغ أو أقصر من ${PASSWORD_LENGTH} خانة. كلمات السرّ من الإعدادات وحدها.`
    );
  return assertPasswordAcceptable(password);
}

/** Every question, asked before the first write; the first wrong answer throws. */
export function stagingSettings(environment: NodeJS.ProcessEnv = process.env): StagingSettings {
  assertStagingSite(environment.CODIQ_PUBLIC_BASE_URL);
  assertStagingDatabase(environment);
  const password = passwordFrom(environment, "CODIQ_STAGING_PASSWORD");
  const email = environment.CODIQ_STAGING_OWNER_EMAIL?.trim();
  if (!email) return { password, owner: null };
  const ownerPassword = passwordFrom(environment, "CODIQ_STAGING_OWNER_PASSWORD");
  if (new Set([password, ownerPassword]).size === 1)
    throw new Error("مرفوض: كلمة سرّ المالك نفسها كلمة سرّ التجّار. اختر للمالك كلمة أخرى.");
  return { password, owner: { email, password: ownerPassword } };
}
