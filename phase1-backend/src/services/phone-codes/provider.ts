/**
 * ق-515 — who carries a code to a phone. The rest of the platform talks to `CodeSender` only.
 *
 * `CODIQ_PHONE_CODES_PROVIDER` chooses it. Unset, nothing is sent and no code is asked for: every
 * order passes as before. `fake` is the test sender; production refuses to start with it
 * (config/session-weakness.ts). The message company's own is one more sender here.
 */
export type PhoneChannel = "whatsapp" | "sms";
type CodeMessage = { to: string; channel: PhoneChannel; code: string; body: string };

interface CodeSender {
  /** Answers whether the message was handed over; it never throws for a refusal. */
  send(message: CodeMessage): Promise<boolean>;
}

/**
 * The test sender. A number that ends in 99 is on no channel, one that ends in 98 is not on
 * WhatsApp. What it sent is kept here, and written on the server's own output for a
 * suite that runs it as a process of its own (tests/helpers/fake-codes.mjs).
 */
export const fakeSent: CodeMessage[] = [];
const fake: CodeSender = {
  async send(message) {
    if (message.to.endsWith("99")) return false;
    if (message.to.endsWith("98") && message.channel === "whatsapp") return false;
    fakeSent.push(message);
    process.stdout.write(`${JSON.stringify({ fakePhoneCode: message })}\n`);
    return true;
  },
};

/** Null while no company is tied: the step is off everywhere. */
export function codeSender(): CodeSender | null {
  const chosen = process.env.CODIQ_PHONE_CODES_PROVIDER?.trim() ?? "";
  if (!chosen) return null;
  if (chosen === "fake") return fake;
  throw new Error(`Unknown CODIQ_PHONE_CODES_PROVIDER: ${chosen}`);
}
