/** «١٢ تركيبة»، «٥٥ قطعة»: a count with its noun. */
import { t } from "@/i18n";
import { counted } from "@/lib/offer";

export const countedCombinations = (count: number) =>
  counted(count, {
    one: t("options.count.one"),
    two: t("options.count.two"),
    few: t("options.count.few"),
    many: t("options.count.many"),
  });

export const countedPieces = (count: number) =>
  counted(count, {
    one: t("options.pieces.one"),
    two: t("options.pieces.two"),
    few: t("options.pieces.few"),
    many: t("options.pieces.many"),
  });
