/** zod shapes for a store customer's sign-in (ق-519). */
import { z } from "zod";
import { typedCode } from "../../http/schemas/typed-code.js";

const phone = z.string().trim().min(8).max(20);
const email = z.string().trim().min(3).max(320);
/** `createPasswordHash` owns the password's rules. */
const password = z.string().max(200);

export const askCodeSchema = z.discriminatedUnion("by", [
  z.object({ by: z.literal("phone"), phone, channel: z.enum(["whatsapp", "sms"]) }),
  z.object({ by: z.literal("email"), email }),
]);

/** `password`: the one he has, typed before the code. `newPassword`: the one he chooses with it. */
const withCode = {
  code: typedCode,
  password: password.optional(),
  newPassword: password.optional(),
};
export const enterSchema = z.discriminatedUnion("by", [
  z.object({ by: z.literal("phone"), phone, ...withCode }),
  z.object({ by: z.literal("email"), email, ...withCode }),
]);

export const emailPasswordSchema = z.object({ email, password });
export const confirmEmailSchema = z.object({ code: typedCode });
