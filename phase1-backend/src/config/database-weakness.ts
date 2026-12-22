/** What is wrong with a database address that is present (ق-402). */
import { APP_ROLE, roleOf } from "../db/app-role.js";

/** Hosts a connection never leaves the machine to reach. */
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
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
      if (LOOPBACK_HOSTS.has(url.hostname)) return false;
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

/**
 * ق-402 — a deployed server signs in as `codiq_app`. The database on this machine is the exception:
 * a developer's or a test's, with one role. It reports; it never stops a server that is running.
 */
export function serverRoleWeakness(
  environment: NodeJS.ProcessEnv
): { names: string[]; consequence: string } | null {
  if (environment.NODE_ENV === "development") return null;
  const name = environment.CODIQ_POSTGRES_URL?.trim() ? "CODIQ_POSTGRES_URL" : "DATABASE_URL";
  const raw = environment[name]?.trim();
  if (!raw || roleOf(raw) === APP_ROLE) return null;
  try {
    if (LOOPBACK_HOSTS.has(new URL(raw).hostname)) return null;
  } catch {
    return null;
  }
  return {
    names: [name],
    consequence:
      "الخادم يتّصل بحساب غير الحساب المحدود codiq_app — استعلامٌ واحد يقدر يغيّر " +
      "الجداول أو سجلّ المال، وبلا حدّ لوقت الانتظار. أضف CODIQ_APP_DB_PASSWORD " +
      "وشغّل الهجرة، واجعل العنوان على codiq_app.",
  };
}
