/**
 * The picture a sign-in app reads to learn the key, on every screen that turns the second step on.
 * It is drawn from the address the SERVER made, never put together here, so the picture and the
 * key written under it cannot disagree, and it goes to no other company. The encoder is fetched
 * when the picture is needed. A failure says nothing: the key and the address are already there.
 */
import { useEffect, useState } from "react";
import { t } from "@/i18n";

const SIDE = 232;

export function useQrImage(uri: string | undefined): string | null {
  const [image, setImage] = useState<string | null>(null);
  useEffect(() => {
    setImage(null);
    if (!uri) return;
    let cancelled = false;
    void import("qrcode")
      .then(({ toDataURL }) =>
        toDataURL(uri, { errorCorrectionLevel: "M", margin: 2, width: SIDE })
      )
      .then((url) => {
        if (!cancelled) setImage(url);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [uri]);
  return image;
}

export function TotpQr({ uri, testId }: { uri: string; testId: string }) {
  const image = useQrImage(uri);
  return image ? <QrFigure src={image} testId={testId} /> : null;
}

export function QrFigure({ src, testId }: { src: string; testId: string }) {
  return (
    <figure className="my-5 flex flex-col items-center gap-2">
      <img
        loading="eager"
        src={src}
        alt={t("totp.qrAlt")}
        data-testid={testId}
        width={SIDE}
        height={SIDE}
        className="rounded-2xl border border-codiq-border"
      />
      <figcaption className="text-xs leading-6 text-codiq-text-muted">{t("totp.qrHow")}</figcaption>
    </figure>
  );
}
