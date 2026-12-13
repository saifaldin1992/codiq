/**
 * Ideas study ت-2 — customer groups. A name is 1–60 characters after trimming; one membership
 * change moves at most 100 customers each way.
 */
import { z } from "zod";

export const customerGroupNameSchema = z.object({ name: z.string().trim().min(1).max(60) });

export const groupParamsSchema = z.object({ groupId: z.string().uuid() }).passthrough();

const customerIds = z.array(z.string().uuid()).max(100).default([]);

export const groupMembersSchema = z
  .object({ add: customerIds, remove: customerIds })
  .refine((change) => change.add.length + change.remove.length > 0, {
    message: "add أو remove",
  });
