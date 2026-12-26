/**
 * ق-534 — reading a printed code from the camera. The phone's own reader does it where there is
 * one (Android); elsewhere (iPhone) ours is fetched, once the camera is open and not before.
 */
export type CodeReader = (video: HTMLVideoElement) => Promise<string | null>;

type Detector = { detect: (from: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type DetectorClass = {
  new (options: { formats: string[] }): Detector;
  getSupportedFormats: () => Promise<string[]>;
};
const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf"];

export async function codeReader(): Promise<CodeReader> {
  const Native = (window as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  const known = (await Native?.getSupportedFormats().catch(() => [])) ?? [];
  const formats = FORMATS.filter((format) => known.includes(format));
  if (Native && formats.includes("ean_13") && formats.includes("code_128")) {
    const detector = new Native({ formats });
    return async (video) => (await detector.detect(video))[0]?.rawValue ?? null;
  }
  return (await import("./own-reader")).ownReader();
}
