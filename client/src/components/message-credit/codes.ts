/** «٨ رموز»، «١٠٠ رمز»: a count of codes with its noun. */
import { t } from "@/i18n";
import { counted } from "@/lib/offer";

export const countedCodes = (count: number) =>
  counted(count, {
    one: t("credit.code.one"),
    two: t("credit.code.two"),
    few: t("credit.code.few"),
    many: t("credit.code.many"),
  });
