/** ق-417 — the words of an account's protection, and what a failed call says. */
import { arProtection } from "@/i18n/ar-protection";

type ProtectionWord = keyof typeof arProtection;

/** An address inside an Arabic sentence, isolated so the text around it cannot reorder it. */
export function say(key: ProtectionWord, email = "") {
  return arProtection[key].replace("{email}", `\u2068${email}\u2069`);
}

export const errorText = (error: unknown) =>
  error instanceof Error && error.message ? error.message : say("failed");
