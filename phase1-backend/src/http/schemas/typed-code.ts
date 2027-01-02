import { z } from "zod";
import { toAsciiDigits } from "../../../../shared/text/digits.js";

/** His keyboard's digits are digits too, and a pasted code may carry spaces. */
export const typedCode = z
  .string()
  .max(40)
  .transform((typed) => toAsciiDigits(typed).replace(/\D/g, ""))
  .pipe(z.string().length(6, "اكتب الأرقام الستة."));
