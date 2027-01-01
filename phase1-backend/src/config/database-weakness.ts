/** What is wrong with a database address that is present (ق-402). */
import { APP_ROLE, roleOf } from "../db/app-role.js";
import { isLoopback, isNeonHost, isPooled } from "../db/database-url.js";

const TLS_MODES = new Set(["require", "verify-ca", "verify-full"]);

/**
 * Security pass 2026-11 — every configured connection string to a host that is
 * not this machine must ask for TLS (`sslmode=require` or stricter). A private
 * network where the database has no certificate (a compose file's `db` service)
 * says so explicitly with CODIQ_DATABASE_PLAINTEXT_OK=true.
 */
export function databaseTlsWeakness(
  environment: NodeJS.ProcessEnv
): { names: string[]; consequence: string } | null {
  if (environment.CODIQ_DATABASE_PLAINTEXT_OK?.trim() === "true") return null;
  const weak = ["DATABASE_URL", "CODIQ_POSTGRES_URL", "CODIQ_POSTGRES_URL_UNPOOLED"].filter(
    (name) => {
      const raw = environment[name]?.trim();
      if (!raw) return false;
      let url: URL;
      try {
        url = new URL(raw);
      } catch {
        return false;
      }
      if (isLoopback(url.hostname)) return false;
      return !TLS_MODES.has(url.searchParams.get("sslmode") ?? "");
    }
  );
  if (!weak.length) return null;
  return {
    names: weak,
    consequence:
      "اتّصال قاعدة البيانات عبر الشبكة بلا TLS — كلمات السرّ المشفّرة والعناوين " +
      "والطلبات تمرّ نصّاً مقروءاً. أضف sslmode=require إلى العنوان، أو " +
      "CODIQ_DATABASE_PLAINTEXT_OK=true لشبكة خاصّة فقط.",
  };
}

/** The address the server signs in with, by the name it was given under. */
function serverAddress(environment: NodeJS.ProcessEnv) {
  const name = environment.CODIQ_POSTGRES_URL?.trim() ? "CODIQ_POSTGRES_URL" : "DATABASE_URL";
  const raw = environment[name]?.trim() ?? "";
  return { name, raw, host: URL.canParse(raw) ? new URL(raw).hostname : "" };
}

/**
 * ق-402 — a deployed server signs in as `codiq_app`. The database on this machine is the exception:
 * a developer's or a test's, with one role. It reports; it never stops a server that is running.
 */
export function serverRoleWeakness(
  environment: NodeJS.ProcessEnv
): { names: string[]; consequence: string } | null {
  if (environment.NODE_ENV === "development") return null;
  const { name, raw, host } = serverAddress(environment);
  if (!host || isLoopback(host) || roleOf(raw) === APP_ROLE) return null;
  return {
    names: [name],
    consequence:
      "الخادم يتّصل بحساب غير الحساب المحدود codiq_app — استعلامٌ واحد يقدر يغيّر " +
      "الجداول أو سجلّ المال، وبلا حدّ لوقت الانتظار. أضف CODIQ_APP_DB_PASSWORD " +
      "وشغّل الهجرة، واجعل العنوان على codiq_app.",
  };
}

/** ق-571 — on Neon the server goes through the pooler: copies of it share few connections. */
export function serverPoolerWeakness(
  environment: NodeJS.ProcessEnv
): { names: string[]; consequence: string } | null {
  if (environment.NODE_ENV === "development") return null;
  const { name, raw, host } = serverAddress(environment);
  if (!isNeonHost(host) || isPooled(raw)) return null;
  return {
    names: [name],
    consequence:
      "الخادم يتّصل بالقاعدة بلا مجمّع الاتصالات — كلّ نسخة منه تفتح اتصالاتها وحدها، " +
      "فتمتلئ القاعدة عند الزحام. انسخ من Neon الرابط المجمّع: اسم مضيفه فيه «-pooler».",
  };
}
