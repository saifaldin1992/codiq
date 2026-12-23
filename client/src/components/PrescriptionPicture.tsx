/** ق-420 — a prescription's picture, and what is said once it is gone: it is kept for one year. */
import { useState } from "react";
import { t } from "@/i18n";

export function PrescriptionPicture(props: { src: string; alt: string; className: string }) {
  const [gone, setGone] = useState(false);
  if (gone)
    return (
      <p className="mt-3 text-sm leading-6" data-testid="prescription-gone">
        {t("prescription.gone")}
      </p>
    );
  return (
    <img
      loading="lazy"
      src={props.src}
      alt={props.alt}
      className={props.className}
      onError={() => setGone(true)}
    />
  );
}
