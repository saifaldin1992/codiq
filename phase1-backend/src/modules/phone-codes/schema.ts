import { z } from "zod";

const phone = z.string().trim().min(8).max(20);
/** His keyboard's digits are digits too, and a pasted code may carry spaces. */
const typedCode = z
  .string()
  .max(40)
  .transform((typed) =>
    typed
      .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
      .replace(/\D/g, "")
  )
  .pipe(z.string().length(6, "اكتب الأرقام الستة."));

export const sendCodeSchema = z.object({ phone, channel: z.enum(["whatsapp", "sms"]) });
export const readCodeSchema = z.object({ phone, code: typedCode });
export const ownerLinkSchema = z.object({ token: z.string().min(40).max(120) });
export const ownerAnswerSchema = ownerLinkSchema.extend({ answer: z.enum(["mine", "not_mine"]) });
