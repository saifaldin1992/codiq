/** ق-516 — what a merchant whose codes run out is told, on his page and over his dashboard. */
import { t } from "@/i18n";
import { countedCodes } from "./codes";

export const lowWords = (left: number) =>
  left > 0
    ? { title: t("credit.low.title", { count: countedCodes(left) }), text: t("credit.low.text") }
    : { title: t("credit.spent.title"), text: t("credit.spent.text") };
