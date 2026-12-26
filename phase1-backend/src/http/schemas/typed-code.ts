import { z } from "zod";

/** His keyboard's digits are digits too, and a pasted code may carry spaces. */
export const typedCode = z
  .string()
  .max(40)
  .transform((typed) =>
    typed
      .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
      .replace(/\D/g, "")
  )
  .pipe(z.string().length(6, "اكتب الأرقام الستة."));
