/**
 * ق-556 — the two places a backup goes to.
 *
 * The usual one (ق-241) is a bucket beside the pictures' own, every six hours. The other is
 * another company's store, once a week, with keys of its own: it is what is left when the account
 * that holds the pictures AND their copies AND the dumps is closed or lost. A command works on it
 * when it is told `--offsite`, and only then; nothing falls back from one place to the other.
 */
import { BACKUP_POLICY } from "./backup-policy.js";
import { resolveBackupStorage, type BackupStorageConfig } from "./backup-storage.js";

interface BackupPlace {
  storage: BackupStorageConfig;
  minimumKeptCopies: number;
  pictureMinutes: number;
}

/** All of them, the region too: Supabase answers a request signed for another region with a no. */
const OFFSITE = [
  "CODIQ_OFFSITE_S3_ENDPOINT",
  "CODIQ_OFFSITE_S3_REGION",
  "CODIQ_OFFSITE_S3_BUCKET",
  "CODIQ_OFFSITE_S3_ACCESS_KEY_ID",
  "CODIQ_OFFSITE_S3_SECRET_ACCESS_KEY",
] as const;

function offsiteStorage(environment: NodeJS.ProcessEnv): BackupStorageConfig {
  const values = OFFSITE.map((name) => environment[name]?.trim() ?? "");
  const missing = OFFSITE.filter((_, at) => !values[at]);
  if (missing.length)
    throw new Error(`[offsite] the second store is not configured: ${missing.join(", ")} unset.`);
  const [endpoint, region, bucket, accessKeyId, secretAccessKey] = values as [
    string,
    string,
    string,
    string,
    string,
  ];
  return {
    endpoint,
    region,
    bucket,
    accessKeyId,
    secretAccessKey,
    forcePathStyle: true,
    failureDomain: "offsite",
    plainUploads: true,
  };
}

/** `x.r2.cloudflarestorage.com` and `y.r2.cloudflarestorage.com` are lost together. */
function companyOf(endpoint: string): string {
  const { hostname, host } = new URL(endpoint);
  return /[a-z]$/i.test(hostname) ? hostname.split(".").slice(-2).join(".") : host;
}

/**
 * Before a copy is written there: the store is another company's, and its key is another key. Not
 * asked of a restore — after a loss, the new pictures' bucket may well stand beside the copy.
 */
export function assertOutside(
  storage: BackupStorageConfig,
  environment: NodeJS.ProcessEnv = process.env
): void {
  for (const family of ["PRODUCT_S3_", "CODIQ_BACKUP_S3_"]) {
    const endpoint = environment[`${family}ENDPOINT`]?.trim();
    if (endpoint && companyOf(endpoint) === companyOf(storage.endpoint))
      throw new Error(
        `[offsite] the second store is at ${companyOf(endpoint)}, where ${family}* already is: ` +
          "losing that account would lose both. Use another company's."
      );
    if (environment[`${family}ACCESS_KEY_ID`]?.trim() === storage.accessKeyId)
      throw new Error(`[offsite] the second store needs a key of its own, not ${family}*'s.`);
  }
}

export function backupPlace(
  offsite: boolean,
  environment: NodeJS.ProcessEnv = process.env
): BackupPlace {
  if (offsite) return { storage: offsiteStorage(environment), ...BACKUP_POLICY.offsite };
  return {
    storage: resolveBackupStorage(environment),
    minimumKeptCopies: BACKUP_POLICY.minimumKeptCopies,
    pictureMinutes: BACKUP_POLICY.pictures.minutesPerRun,
  };
}
