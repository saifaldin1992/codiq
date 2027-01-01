/**
 * Resend over HTTPS: the platform's first mail sender (ADR-004, ق-154), behind the same door as
 * SMTP (notification-provider.ts) and in front of the second sender (second-sender.ts).
 */
import { noteDailyQuota, noteQuotaSpent } from "./daily-quota.js";
import type { EmailMessage } from "./email-message.js";
import { comeBack, senderFrom, unsubscribeHeaders } from "./mail-headers.js";
import type { NotificationProvider, ProviderResult } from "./notification-provider.js";

/**
 * ق-154 — the HTTPS mail channel, and why it had to exist.
 *
 * `pnpm mail:probe` on production answered `ETIMEDOUT` on the IPv4 address of
 * smtp.gmail.com:465 — a timeout, not a refusal, which is the signature of a
 * port nothing is listening on the other side of. Railway's own documentation
 * says it plainly: **"SMTP is only available on the Pro plan and above"**, and
 * outbound SMTP is disabled on Free, Trial and Hobby. So the platform's mail
 * was not misconfigured and the Gmail app password was never wrong — the
 * transport is BLOCKED AT THE HOST, and no amount of correct SMTP settings can
 * cross it.
 *
 * HTTPS is not blocked, so the fix is a provider that speaks it. That is also
 * where this was always going: the pre-launch checklist already required
 * moving off Gmail once the domain existed — Gmail caps at roughly 500
 * recipients a day and mail from an `@gmail.com` sender is filtered far harder
 * than mail from a verified domain. The domain arrived today.
 *
 * SMTP IS KEPT, not replaced: a host that allows the port stays a valid
 * deployment, and the local development story does not change. The selection is
 * by CONFIGURATION, not by environment sniffing — whichever key is present wins,
 * and HTTPS wins when both are, because it is the one that works everywhere.
 */
interface HttpMailSettings {
  apiKey: string;
  from: string;
}

export function httpMailSettingsFromEnv(
  env: NodeJS.ProcessEnv = process.env
): HttpMailSettings | null {
  const apiKey = env.CODIQ_RESEND_API_KEY?.trim();
  // `CODIQ_MAIL_FROM` is the transport-neutral name. It falls back to the SMTP
  // one so that switching transports does not require re-typing an address that
  // is already correct in production.
  const from = env.CODIQ_MAIL_FROM?.trim() || env.CODIQ_SMTP_FROM?.trim();
  if (!apiKey || !from) return null;
  return { apiKey, from: senderFrom(from, env) };
}

/** What Resend's answer says of itself: the message's number, or the short name of an error. */
async function saidBy(response: Response): Promise<{ id?: string; name: string; about: string }> {
  const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return { name: "unreadable_body", about: "" };
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  return { id: text(body.id), name: text(body.name) || "error", about: text(body.message) };
}

/**
 * Is it the message itself that is refused? 422 is, and so is a 400 that names its `to`; everything
 * else — a key, our own sender address, a quota, a server — is about the channel, and is retried
 * until somebody mends it.
 */
function refusesTheMessage(status: number, { name, about }: { name: string; about: string }) {
  if (status === 422) return name !== "invalid_from_address";
  return status === 400 && name === "validation_error" && /[`"']to[`"']/.test(about);
}

/**
 * The HTTPS transport (Resend). One POST per message, no connection to keep.
 *
 * EVERY REQUEST CARRIES A DEADLINE. The reason is not theoretical: the SMTP
 * attempt that exposed this whole problem sat in `processing` for two full
 * minutes holding an outbox row, because a blocked port does not refuse — it
 * hangs. `AbortSignal.timeout` turns that into a fast, retryable failure with a
 * name, which is what the outbox ladder is built to handle.
 *
 * The API key never reaches an outcome string. Resend's error bodies do not
 * contain it, but the outcome is written to `notification_outbox.last_outcome`
 * and read by merchants' support requests, so only the status code and the
 * provider's short error NAME are recorded — never a body, never a header.
 */
export class HttpEmailProvider implements NotificationProvider {
  readonly name = "resend-email";
  patienceMs = 20_000;
  private readonly settings: HttpMailSettings;
  private readonly endpoint: string;

  constructor(settings: HttpMailSettings, endpoint = "https://api.resend.com") {
    this.settings = settings;
    this.endpoint = endpoint;
  }

  async sendEmail(message: EmailMessage): Promise<ProviderResult> {
    try {
      const response = await fetch(`${this.endpoint}/emails`, {
        method: "POST",
        // ASVS V15.3.2: the provider API never redirects; following one would
        // carry the API key to wherever it pointed.
        redirect: "error",
        headers: {
          authorization: `Bearer ${this.settings.apiKey}`,
          "content-type": "application/json",
          ...(message.key ? { "idempotency-key": message.key } : {}),
        },
        // `reply_to` is omitted entirely when absent — Resend rejects a null.
        body: JSON.stringify({
          from: this.settings.from,
          to: [message.to],
          subject: message.subject,
          text: message.body,
          ...(message.html ? { html: message.html } : {}),
          ...(message.replyTo ? { reply_to: [message.replyTo] } : {}),
          ...(message.unsubscribe ? { headers: unsubscribeHeaders(message.unsubscribe) } : {}),
        }),
        signal: AbortSignal.timeout(this.patienceMs),
      });
      noteDailyQuota(response);
      const said = await saidBy(response);
      if (response.ok)
        return { ok: true, outcome: "http_accepted", ...(said.id ? { messageId: said.id } : {}) };
      const { name } = said;
      // The key was used, with a body that has moved since (a forecast, a link): it went out then.
      if (response.status === 409 && name === "invalid_idempotent_request")
        return { ok: true, outcome: "http_accepted_before" };
      const outcome = `http_failed:${response.status}:${name}`;
      if (name === "daily_quota_exceeded")
        return { ok: false, outcome, retryAfterMs: noteQuotaSpent() };
      const final = refusesTheMessage(response.status, said);
      return { ok: false, outcome, ...(final ? { final } : {}), ...comeBack(response) };
    } catch (error) {
      const code = error instanceof Error ? error.name : "HTTP_ERROR";
      return { ok: false, outcome: `http_failed:${code}` };
    }
  }

  /**
   * Proves the credential without sending: Resend answers `GET /domains` for a
   * valid key and 401 for an invalid one. The same shape as the SMTP probe's
   * `verifyTransport`, so `mail:probe` treats both transports identically.
   * ق-576: a key that may only send is refused there by name, and it is the key to use here.
   */
  async verifyTransport(): Promise<{ ok: true } | { ok: false; error: unknown }> {
    try {
      const response = await fetch(`${this.endpoint}/domains`, {
        redirect: "error",
        headers: { authorization: `Bearer ${this.settings.apiKey}` },
        signal: AbortSignal.timeout(20_000),
      });
      if (response.ok) return { ok: true };
      if (response.status === 401 && (await saidBy(response)).name === "restricted_api_key")
        return { ok: true };
      return {
        ok: false,
        error: new Error(
          `HTTP ${response.status} from ${this.endpoint}/domains — the API key was refused or the account is not usable.`
        ),
      };
    } catch (error) {
      return { ok: false, error };
    }
  }

  async sendSms(): Promise<ProviderResult> {
    return { ok: false, outcome: "sms_not_configured" };
  }
}
