/** ق-420 — deleting an account asks for its password, when it has one. */
import { z } from "zod";

export const eraseAccountSchema = z.object({ password: z.string().max(200).optional() });

/** ق-505: the merchant's side: which customer, and which request. */
export const erasedCustomerParams = z.object({ customerId: z.uuid() });
export const erasureRequestParams = z.object({ requestId: z.uuid() });
