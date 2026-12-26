/** ق-534 — the camera, open until a code is read or he closes it. */
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { codeReader } from "@/lib/barcode/read-frames";

const BETWEEN_READS_MS = 150;
const BACK_CAMERA = {
  video: { facingMode: "environment", width: { ideal: 1280 } },
} satisfies MediaStreamConstraints;

const whyNot = (error: unknown) =>
  t((error as Error)?.name === "NotFoundError" ? "scan.missing" : "scan.refused");

/** Reads frames until one holds a code, or `stopped` says so. */
async function firstCode(video: HTMLVideoElement, stopped: () => boolean) {
  const read = await codeReader();
  while (!stopped()) {
    const code = video.videoWidth ? await read(video) : null;
    if (code) return code;
    await new Promise((resolve) => setTimeout(resolve, BETWEEN_READS_MS));
  }
  return null;
}

export function CameraScan(props: { onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const onCode = useRef(props.onCode);
  onCode.current = props.onCode;
  useEffect(() => {
    let over = false;
    let stream: MediaStream | null = null;
    const stop = () => stream?.getTracks().forEach((track) => track.stop());
    void (async () => {
      try {
        if (!navigator.mediaDevices) throw new DOMException("", "NotFoundError");
        stream = await navigator.mediaDevices.getUserMedia(BACK_CAMERA);
        if (over || !video.current) return stop();
        video.current.srcObject = stream;
        await video.current.play();
        const code = await firstCode(video.current, () => over);
        if (code && !over) onCode.current(code);
      } catch (error) {
        if (!over) setFailure(whyNot(error));
      }
    })();
    return () => {
      over = true;
      stop();
    };
  }, []);
  return (
    <div className="space-y-2" data-testid="camera-scan">
      <Notice tone="danger">{failure}</Notice>
      {failure ? null : (
        <>
          <video
            ref={video}
            muted
            playsInline
            className="aspect-[4/3] w-full rounded-2xl bg-codiq-surface-sunken object-cover"
          />
          <p className="text-sm text-codiq-text-secondary">{t("scan.hint")}</p>
        </>
      )}
      <Button type="button" variant="outline" size="sm" onClick={props.onClose}>
        {t("scan.close")}
      </Button>
    </div>
  );
}
