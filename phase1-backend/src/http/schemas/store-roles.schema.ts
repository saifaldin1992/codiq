/**
 * Ideas study ع-3 — a store's own roles. A name is 1–60 characters after trimming; the codes are
 * the store permission codes less team.manage (`CUSTOM_ROLE_CODES`, which the database's CHECK
 * also holds), at least one, each once.
 */
import { z } from "zod";
import { CUSTOM_ROLE_CODES } from "../../auth/staff-permissions.js";

const codes = z
  .array(z.enum(CUSTOM_ROLE_CODES as [string, ...string[]]))
  .min(1)
  .transform((list) => Array.from(new Set(list)).sort());

const name = z.string().trim().min(1).max(60);

export const createStoreRoleSchema = z.object({ name, permissions: codes });

export const updateStoreRoleSchema = z
  .object({ name: name.optional(), permissions: codes.optional() })
  .refine((change) => change.name !== undefined || change.permissions !== undefined, {
    message: "name أو permissions",
  });

export const storeRoleParamsSchema = z.object({ roleId: z.string().uuid() }).passthrough();

export const assignStoreRoleSchema = z.object({ roleId: z.string().uuid().nullable() });
