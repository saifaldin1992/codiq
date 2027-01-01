/**
 * ق-402، ق-571 — prints the address the deployed server signs in with: the pooled address as it was
 * copied from Neon, on the `codiq_app` role, with the settings the server needs. The deploy
 * workflow masks it before it is used. An address that does not go through the pooler, or no
 * password for that role, stops the deploy here — before the migrations, with the live site
 * untouched. Neither message names a host: the workflow's log is public.
 */
import { appRoleUrl } from "../src/db/app-role.js";
import { isLoopback, isPooled, resolveCodiqDatabaseUrl } from "../src/db/database-url.js";

function stop(message: string): never {
  console.error(`::error::${message}`);
  process.exit(1);
}

const address = resolveCodiqDatabaseUrl();
if (!isPooled(address) && !isLoopback(new URL(address).hostname))
  stop(
    "رابط الخادم لا يمرّ بمجمّع الاتصالات. في صفحة Neon اضغط Connect وشغّل «Connection pooling»، " +
      "ثم انسخ الرابط الذي في اسم مضيفه «-pooler» إلى السرّ CODIQ_DB_URL_POOLED، وأعد النشر."
  );
const url = appRoleUrl(address, process.env.CODIQ_APP_DB_PASSWORD);
if (!url)
  stop(
    "السرّ CODIQ_APP_DB_PASSWORD فارغ. الخادم يدخل القاعدة بالحساب المحدود codiq_app لا بحساب " +
      "المالك: ضع كلمة سرّ طويلة عشوائية بهذا الاسم في أسرار البيئة نفسها، وأعد النشر."
  );
process.stdout.write(url);
