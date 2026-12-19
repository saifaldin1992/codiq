/**
 * ق-322 — the platform's push identity (VAPID, RFC 8292). OFF until the owner puts both keys in
 * the secrets: without them nothing is offered to a browser and nothing is sent.
 *
 * Generate the pair once with `npx web-push generate-vapid-keys`; the public key is handed to
 * every browser that subscribes, so changing it later orphans every subscription.
 */
const DEFAULT_SUBJECT = "mailto:support@codiq.app";

type VapidKeys = { publicKey: string; privateKey: string; subject: string };

/** Read per call: the suite switches it on and off, and a deploy sets it once. */
export function vapidKeys(environment: NodeJS.ProcessEnv = process.env): VapidKeys | null {
  const publicKey = environment.CODIQ_VAPID_PUBLIC_KEY?.trim();
  const privateKey = environment.CODIQ_VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return null;
  const subject = environment.CODIQ_VAPID_SUBJECT?.trim() || DEFAULT_SUBJECT;
  return { publicKey, privateKey, subject };
}
