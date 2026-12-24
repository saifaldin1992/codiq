/**
 * MD-4 «البائع الاجتماعي» — a ready-to-post product image, generated in the
 * merchant's own browser.
 *
 * WHY THE CLIENT. A server-side renderer would mean a second Arabic text stack
 * (fonts, shaping, RTL) that has to agree with the browser's, plus image
 * processing on request for something a merchant does a few times a day. The
 * browser already shapes Arabic correctly and already has the product image in
 * cache. Nothing here touches the server beyond fetching that image.
 *
 * WHAT IT PROMISES. Every figure on the card comes from the product as the API
 * returned it. A share image that says a price the storefront does not honour is
 * worse than no share image: the shopper arrives, sees a different number, and
 * the merchant looks dishonest for a rounding decision he never made.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useModal } from "@/hooks/useFocusTrap";
import { iqd } from "@/lib/locale";
import { Skeleton } from "@/components/ui/skeleton";
import { Notice } from "@/components/ui/notice";
import { optional } from "@/lib/net";
import { drawShareImage, HEIGHT, WIDTH } from "@/lib/share-image";

/**
 * `imageUrl` is passed in rather than derived: the merchant dashboard and the
 * storefront serve the same photo from different paths, and a component that
 * guessed would work in one place and silently draw an empty box in the other.
 */
interface ShareProduct {
  id: string;
  name: string;
  priceIqd: number;
  imageUrl?: string | null;
}

/** The name its shoppers see; empty for a store that is not open to them yet. */
async function publicStoreName(storeSlug: string) {
  const url = `/api/store/${encodeURIComponent(storeSlug)}/public-config`;
  return (await optional<{ name: string }>(url, { background: true }))?.name ?? "";
}

export function ProductShareCard({
  storeSlug,
  product,
  onClose,
}: {
  storeSlug: string;
  product: ShareProduct;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modal = useModal("صورة جاهزة للنشر", onClose);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);

  // The public link a shopper follows. This component is mounted in the merchant
  // DASHBOARD, so the origin is always the platform's — custom domains are not
  // routed by Host anywhere yet, and pretending otherwise here would put a link
  // on a post that resolves nowhere.
  const productUrl = `${window.location.origin}/store/${storeSlug}/products/${product.id}`;

  const draw = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setFailure("متصفحك لا يدعم توليد الصورة.");
      setBusy(false);
      return;
    }
    setBusy(true);
    try {
      await drawShareImage(ctx, {
        name: product.name,
        price: iqd(product.priceIqd),
        store: await publicStoreName(storeSlug),
        link: productUrl.replace(/^https?:\/\//, ""),
        imageUrl: product.imageUrl,
      });
      const generated = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png")
      );
      setBlob(generated);
      setFailure(null);
    } catch {
      setFailure("تعذر توليد الصورة.");
    } finally {
      setBusy(false);
    }
  }, [ // eslint-disable-line react-hooks/exhaustive-deps
    product.id,
    product.imageUrl,
    product.name,
    product.priceIqd,
    storeSlug,
    productUrl,
  ]);

  useEffect(() => {
    void draw();
  }, [draw]);

  const fileName = `codiq-${product.id}.png`;
  function download() {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function share() {
    if (!blob) return;
    const file = new File([blob], fileName, { type: "image/png" });
    // `canShare` is checked with the actual file: a browser may have `share`
    // and still refuse files, and calling it then throws in the user's face.
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          text: `${product.name} — ${iqd(product.priceIqd)}`,
          url: productUrl,
        });
        return;
      } catch {
        /* the merchant dismissed the sheet; that is not an error */ return;
      }
    }
    download();
  }

  return (
    <div
      {...modal}
      data-testid="share-card"
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-codiq-scrim/50 p-4 outline-none"
    >
      <div className="w-full max-w-sm space-y-3 rounded-3xl bg-codiq-surface p-4 shadow-xl">
        <div className="flex items-center justify-between">
          <p className="text-sm font-bold text-codiq-accent-strong">صورة جاهزة للنشر</p>
          <Button
            size="sm"
            variant="ghost"
            onClick={onClose}
            className="text-codiq-text-secondary"
          >
            إغلاق
          </Button>
        </div>
        <div className="relative overflow-hidden rounded-2xl bg-codiq-accent-strong">
          <canvas
            ref={canvasRef}
            width={WIDTH}
            height={HEIGHT}
            className="block h-auto w-full"
            role="img"
            aria-label={`صورة مشاركة لمنتج ${product.name}`}
          />
          {busy ? <Skeleton className="absolute inset-0 rounded-none opacity-80" /> : null}
        </div>
        <Notice tone="danger">{failure}</Notice>
        <p className="text-[11px] leading-5 text-codiq-text-muted">
          السعر والاسم مأخوذان من المنتج كما هو الآن. إن غيّرتهما، أعد توليد الصورة.
        </p>
        <div className="flex gap-2">
          <Button
            type="button"
            disabled={!blob}
            onClick={() => void share()}
            className="flex-1 bg-codiq-accent hover:bg-codiq-accent-hover"
          >
            <Share2 className="ml-1 h-4 w-4" /> مشاركة
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!blob}
            onClick={download}
          >
            <Download className="ml-1 h-4 w-4" /> تنزيل
          </Button>
        </div>
      </div>
    </div>
  );
}
