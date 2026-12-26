import { z } from "zod";
import { typedCode } from "../../http/schemas/typed-code.js";

const phone = z.string().trim().min(8).max(20);

export const sendCodeSchema = z.object({ phone, channel: z.enum(["whatsapp", "sms"]) });
export const readCodeSchema = z.object({ phone, code: typedCode });
export const ownerLinkSchema = z.object({ token: z.string().min(40).max(120) });
export const ownerAnswerSchema = ownerLinkSchema.extend({ answer: z.enum(["mine", "not_mine"]) });
