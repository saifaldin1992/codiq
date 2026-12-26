/** Counts of lines and pieces, with their nouns. */
import { t } from "@/i18n";
import { counted } from "@/lib/offer";

export const lines = (count: number) =>
  counted(count, {
    one: t("shelf.line.one"),
    two: t("shelf.line.two"),
    few: t("shelf.line.few"),
    many: t("shelf.line.many"),
  });
export const pieces = (count: number) =>
  count
    ? counted(count, {
        one: t("shelf.piece.one"),
        two: t("shelf.piece.two"),
        few: t("shelf.piece.few"),
        many: t("shelf.piece.many"),
      })
    : t("shelf.zero");

export const fullName = (line: { name: string; option: string | null }) =>
  [line.name, line.option].filter(Boolean).join(" ");
