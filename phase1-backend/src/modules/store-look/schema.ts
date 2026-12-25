/** zod shapes for «هوية متجري». A field left out keeps what is saved. */
import { z } from "zod";
import { HEX_COLOUR, STORE_FONTS } from "../../../../shared/storefront/theme.js";

/** A new picture comes as a file under the same name; the word takes the saved one away. */
const picture = z.literal("none", { message: "أرفق الصورة أو احذفها" });

export const storeLookSchema = z.object({
  /** «default» is the colour every store starts with. */
  accent: z
    .string()
    .trim()
    .toLowerCase()
    .refine((value) => value === "default" || HEX_COLOUR.test(value), "اللون غير صحيح")
    .transform((value) => (value === "default" ? null : value))
    .optional(),
  font: z.enum(STORE_FONTS, { message: "خط غير معروف" }).optional(),
  logo: picture.optional(),
  icon: picture.optional(),
  cover: picture.optional(),
});
export type StoreLookInput = z.infer<typeof storeLookSchema>;
