/**
 * ق-554 — what filling the staging site asks before it writes one row: which database this is,
 * which site it belongs to, and the passwords. Production answers none of the first two, so it is
 * refused with nothing written; no password is ever in this repository.
 */
import { assertPasswordAcceptable } from "../../src/auth/password-policy.js";
import { resolveCodiqDatabaseUrl } from "../../src/db/database-url.js";

export interface StagingSettings {
  database: string;
  /** Opens every made-up merchant, employee and customer. */
  password: string;
  /** Opens the owner's panel; null when the owner's account is made another way. */
  owner: { email: string; password: string } | null;
}

/** The names of these accounts are public, so their password is asked to be longer than most. */
const PASSWORD_LENGTH = 12;

/**
 * The database a connection string reaches, by a name no other one has: Supabase's project ref,
 * else «host/name». A region's pooler host serves every project in it, so it names none of them.
 */
export function databaseIdentity(url: string): string {
  const { hostname, username, pathname } = new URL(url);
  const direct = /^db\.([a-z0-9]+)\.supabase\.co$/.exec(hostname);
  if (direct) return direct[1];
  const [, project] = decodeURIComponent(username).split(".");
  if (hostname.endsWith(".pooler.supabase.com") && project) return project;
  return `${hostname}${decodeURIComponent(pathname)}`;
}

function assertStagingSite(address: string | undefined) {
  const host = address && URL.canParse(address) ? new URL(address).hostname : "";
  if (host.startsWith("staging.") || host === "localhost" || host === "127.0.0.1") return;
  throw new Error(
    `مرفوض: CODIQ_PUBLIC_BASE_URL هو «${address || "فارغ"}»، وهذا الأمر للموقع التجريبي وحده (عنوان يبدأ بـ staging).`
  );
}

function assertStagingDatabase(environment: NodeJS.ProcessEnv): string {
  const database = databaseIdentity(resolveCodiqDatabaseUrl(environment));
  const named = environment.CODIQ_STAGING_DATABASE?.trim();
  if (!named)
    throw new Error(
      "مرفوض: اكتب في CODIQ_STAGING_DATABASE اسم قاعدة الموقع التجريبي (رمز مشروعها في Supabase)."
    );
  if (named !== database)
    throw new Error(
      `مرفوض: الاتصال يصل إلى قاعدة «${database}»، والقاعدة التجريبيّة المكتوبة هي «${named}».`
    );
  return database;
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
  const database = assertStagingDatabase(environment);
  const password = passwordFrom(environment, "CODIQ_STAGING_PASSWORD");
  const email = environment.CODIQ_STAGING_OWNER_EMAIL?.trim();
  if (!email) return { database, password, owner: null };
  const ownerPassword = passwordFrom(environment, "CODIQ_STAGING_OWNER_PASSWORD");
  if (new Set([password, ownerPassword]).size === 1)
    throw new Error("مرفوض: كلمة سرّ المالك نفسها كلمة سرّ التجّار. اختر للمالك كلمة أخرى.");
  return { database, password, owner: { email, password: ownerPassword } };
}
