/**
 * WA-1 (ق-139) — recording a manual WhatsApp tap.
 *
 * The body carries the templateKey ONLY. The message body is deliberately not
 * accepted from the client: the server re-renders and stores what IT rendered,
 * or the audit is worthless. The service answers which of them this store and
 * this order have (ق-552).
 */
import { z } from "zod";

export const recordWhatsappSendSchema = z.object({
  templateKey: z.enum([
    "orderCreated",
    "courierDispatched",
    "orderCompleted",
    "noAnswer",
    "courierParcel",
  ]),
});
