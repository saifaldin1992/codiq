/**
 * ق-549 — when Resend refuses a message or does not answer in its time, the same message goes from
 * Cloudflare Email Service. Off until the second sender's settings are written.
 *
 * The message arrives once, as far as two companies that cannot see each other allow:
 *   · a refusal (a key, a quota, a rate) means Resend did not take it: the second sends at once;
 *   · no answer, or a fault of its own, may mean it was taken and only the answer was lost. Resend
 *     is asked again with the message's key, and says «taken» without sending it twice. Silent
 *     again, the second sends;
 *   · what is wrong with the message itself, or is still in Resend's hands, is not the second's.
 *
 * Cloudflare carries transactional mail only, so a marketing message waits for Resend.
 */
import { logger } from "../logging/logger.js";
import { CloudflareEmailProvider, cloudflareMailSettingsFromEnv } from "./cloudflare-mail.js";
import type { EmailMessage } from "./email-message.js";
import type {
  HttpEmailProvider,
  NotificationProvider,
  ProviderResult,
} from "./notification-provider.js";

/** How long Resend has to answer when another can send in its place. */
const PATIENCE_MS = 10_000;

/** How long Resend is left alone after it answered nobody: the queue does not wait on it. */
const LEFT_ALONE_MS = 60 * 1000;

export class SecondSenderProvider implements NotificationProvider {
  readonly name = "resend-email, then cloudflare-email";
  readonly first: HttpEmailProvider;
  readonly second: CloudflareEmailProvider;
  private leftAloneUntil = 0;

  constructor(first: HttpEmailProvider, second: CloudflareEmailProvider) {
    this.first = first;
    this.second = second;
    first.patienceMs = PATIENCE_MS;
  }

  async sendEmail(message: EmailMessage): Promise<ProviderResult> {
    if (message.unsubscribe) return this.first.sendEmail(message);
    const answer = await this.askFirst(message);
    if (answer.ok || answer.final || answer.outcome === IN_ITS_HANDS) return answer;
    const sent = await this.second.sendEmail(message);
    logger.warn("mail.second_sender", { first: answer.outcome, second: sent.outcome });
    if (sent.ok || sent.final) return sent;
    const outcome = `mail_refused_twice:${why(answer)} / ${why(sent)}`;
    return { ok: false, outcome };
  }

  private async askFirst(message: EmailMessage): Promise<ProviderResult> {
    if (Date.now() < this.leftAloneUntil) return NO_ANSWER;
    const answer = await this.first.sendEmail(message);
    if (answer.ok || refused(answer) || !message.key) return answer;
    const again = await this.first.sendEmail(message);
    if (!again.ok && !status(again)) this.leftAloneUntil = Date.now() + LEFT_ALONE_MS;
    return again;
  }

  sendSms() {
    return this.first.sendSms();
  }
}

/** The first sender alone, or the two together when the second's settings are written. */
export function withSecondSender(first: HttpEmailProvider, env: NodeJS.ProcessEnv) {
  const settings = cloudflareMailSettingsFromEnv(env);
  return settings ? new SecondSenderProvider(first, new CloudflareEmailProvider(settings)) : first;
}

/** The same message, asked twice at once: the first of the two is still going out. */
const IN_ITS_HANDS = "http_failed:409:concurrent_idempotent_requests";
const NO_ANSWER: ProviderResult = { ok: false, outcome: "http_failed:TimeoutError" };

/** The code after «http_failed:», when there was an answer to carry one. */
const status = ({ outcome }: ProviderResult) => Number(/^[a-z]+_failed:(\d{3})/.exec(outcome)?.[1]);
const refused = (answer: ProviderResult) => status(answer) < 500;
const why = ({ outcome }: ProviderResult) => outcome.slice(outcome.indexOf(":") + 1);
