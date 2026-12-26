/** The reader for a browser that has none of its own. Fetched with the camera. */
// Each part from its own file: the package's front door brings every kind of code with it.
import * as canvasPicture from "@zxing/library/esm/browser/HTMLCanvasElementLuminanceSource";
import BinaryBitmap from "@zxing/library/esm/core/BinaryBitmap";
import HybridBinarizer from "@zxing/library/esm/core/common/HybridBinarizer";
import MultiFormatOneDReader from "@zxing/library/esm/core/oned/MultiFormatOneDReader";
import type { CodeReader } from "./read-frames";

/** Wide enough for a printed code's thinnest bar, small enough to read several times a second. */
const WIDTH = 960;

export function ownReader(): CodeReader {
  const canvas = document.createElement("canvas");
  const reader = new MultiFormatOneDReader();
  return async (video) => {
    const scale = Math.min(1, WIDTH / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    try {
      const picture = new HybridBinarizer(
        new canvasPicture.HTMLCanvasElementLuminanceSource(canvas)
      );
      return reader.decode(new BinaryBitmap(picture)).getText();
    } catch {
      return null; // no code in this frame
    }
  };
}
