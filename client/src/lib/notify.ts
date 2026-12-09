/**
 * ق-285 — a quick confirmation («تم الحفظ», «نُسخ الرابط») pops up in a toast and leaves on
 * its own. An ERROR never does: it stays inline beside the field that caused it, because it
 * has to be read and fixed (pnpm notify:guard holds both halves).
 */
import { toast } from "sonner";
import { t } from "@/i18n";

export function notifyDone(text: string) {
  toast.success(text);
}

/**
 * Copies, then says so. The clipboard is absent over plain http and a browser may refuse it:
 * then nothing pops up and the answer is false, for a screen that offers the text instead.
 */
export async function copyAndNotify(
  text: string,
  message: string = t("copy.link")
): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    notifyDone(message);
    return true;
  } catch {
    return false;
  }
}
