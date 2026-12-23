/**
 * The prescription file on the order screen: the picture for the store's own team, a privacy note
 * for the platform (medical data stays with the store), or «not uploaded yet».
 */
import { t } from "@/i18n";
import { PrescriptionPicture } from "@/components/PrescriptionPicture";
import type { Scope } from "./shared";

const NOTE = "mt-3 text-sm leading-6 text-codiq-text-muted";

export function PrescriptionFile(props: { hasFile: boolean; scope: Scope; src: string }) {
  if (!props.hasFile) return <p className={NOTE}>{t("prescription.order.notUploaded")}</p>;
  if (props.scope.kind === "platform")
    return <p className={NOTE}>{t("prescription.order.storeOnly")}</p>;
  return (
    <PrescriptionPicture
      src={props.src}
      alt={t("prescription.order.alt")}
      className="mt-4 max-h-72 rounded-2xl border border-codiq-border object-contain"
    />
  );
}
