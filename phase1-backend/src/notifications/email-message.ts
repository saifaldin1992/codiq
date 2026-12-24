/** One mail as a provider takes it (notification-provider.ts), whoever wrote it. */
export interface EmailMessage {
  to: string;
  subject: string;
  body: string;
  /** The same words laid out, for a mail that has a layout (mail-layout.ts). */
  html?: string;
  /**
   * ق-184 — where a reply goes. Optional because it is NOT the same answer for
   * every recipient; the outbox worker decides per row. See `supportReplyTo`.
   */
  replyTo?: string;
  /**
   * ق-427 — names the message, the same on every attempt: a provider that already took it answers
   * without sending it again, however the first answer was lost.
   */
  key?: string;
  /** Marketing only: the address that stops it, for the inbox's own button. */
  unsubscribe?: string;
}
