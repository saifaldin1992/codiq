/** zod shapes for Codiq's own look. A field left out keeps what is published. */
import { z } from "zod";
import {
  BUTTON_SHAPES,
  IDENTITY_FONTS,
  isHexColour,
  type ButtonShape,
} from "../../../../shared/platform/identity.js";

const colour = z.string().refine(isHexColour, "اللون غير صحيح");
/** A new picture comes as a file under the same name; the word brings Codiq's own back. */
const picture = z.literal("default", { message: "أرفق الملف أو اختر الافتراضي" });

export const identityPublishSchema = z.object({
  accent: colour.optional(),
  live: colour.optional(),
  font: z.enum(IDENTITY_FONTS, { message: "خط غير معروف" }).optional(),
  buttons: z
    .enum(Object.keys(BUTTON_SHAPES) as [ButtonShape, ...ButtonShape[]], {
      message: "شكل غير معروف",
    })
    .optional(),
  logo: picture.optional(),
  icon: picture.optional(),
});
export type IdentityPublishInput = z.infer<typeof identityPublishSchema>;

export const identityVersionSchema = z.coerce.number().int().min(0).max(1_000_000);
