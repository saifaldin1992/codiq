/**
 * ق-402 — prints the address the deployed server signs in with: the pooled address, on the
 * `codiq_app` role. The deploy workflow masks it before it is used. Without a password for that
 * role there is no such address, and the deploy stops here — before the migrations, with the live
 * site untouched — rather than run the server as the database owner.
 */
import { appRoleUrl } from "../src/db/app-role.js";
import { resolveCodiqDatabaseUrl } from "../src/db/database-url.js";

const url = appRoleUrl(resolveCodiqDatabaseUrl(), process.env.CODIQ_APP_DB_PASSWORD);
if (!url) {
  console.error(
    "::error::CODIQ_APP_DB_PASSWORD is not set. The server signs in as codiq_app, not as the " +
      "database owner: add a long random password under that name in GitHub → Settings → " +
      "Environments → production → Secrets, and run the deploy again."
  );
  process.exit(1);
}
process.stdout.write(url);
