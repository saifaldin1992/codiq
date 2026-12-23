import { z } from "zod";
import { CONTACT_MARKS } from "../../../../shared/orders/contact-marks.js";

export const contactMarkSchema = z.object({ mark: z.enum(CONTACT_MARKS) });
