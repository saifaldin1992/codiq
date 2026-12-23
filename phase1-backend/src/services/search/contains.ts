/**
 * ق-455 — «this text has these words in it», for the short lists that need no ranking (a video's
 * caption, a store's name, a brand's): both sides folded by the database's own rule, the one the
 * product search uses, so a word finds the same rows from an Arabic keyboard and a Kurdish one
 * (ق-404). Words that fold away to nothing match nothing.
 */
import { Prisma } from "@prisma/client";

export const containsWords = (column: Prisma.Sql, words: string) =>
  Prisma.sql`(codiq_ar_normalize_v2(${words}) <> '' AND codiq_ar_normalize_v2(${column})
    LIKE '%' || codiq_like_escape(codiq_ar_normalize_v2(${words})) || '%')`;
