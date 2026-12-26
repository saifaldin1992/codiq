/** ق-529 — what the owner's monitoring pages send. */
import { z } from "zod";
import { ALERT_SWITCHES } from "../../services/platform-alert-log.js";

export const SIGN_IN_GROUPS = ["all", "mine", "shops"] as const;

export const signInsReadSchema = z.object({ who: z.enum(SIGN_IN_GROUPS).default("all") });

/** The fault as the owner reads it, and what the merchants will. */
export const announceSchema = z.object({
  subject: z.string().min(1).max(80),
  title: z.string().trim().min(3).max(160),
  message: z.string().trim().min(3).max(300),
});

/** What the merchants read once it is over. */
export const announcedOverSchema = z.object({ message: z.string().trim().min(3).max(300) });

export const alertSwitchSchema = z.object({ kind: z.enum(ALERT_SWITCHES), on: z.boolean() });
