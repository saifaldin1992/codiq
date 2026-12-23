/**
 * ق-478 — the pictures of a product already saved, published or not: add, crop, remove, and move
 * one place at a time with two buttons (a finger on a phone drags the page, not a picture). Each
 * change is saved at once and the server's own list is what shows after it.
 */
import { useState } from "react";
import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { askDelete } from "@/components/ui/confirm-dialog";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { dashboardApi, failureText } from "@/lib/dashboard-api";
import { notifyDone } from "@/lib/notify";
import {
  movedPicture,
  orderPictures,
  PICTURES_MAX,
  refusePictures,
  removePicture,
  uploadPictures,
  type ProductPicture,
} from "@/lib/product-pictures";
import { PicturePicker } from "./picture-picker";

type Props = {
  /** The catalog's API base, `/api/merchant/stores/<slug>/catalog`. */
  base: string;
  product: { id: string; images: ProductPicture[] };
  onChanged: () => void;
};

function usePictures({ base, product, onChanged }: Props) {
  const url = `${base}/products/${product.id}/images`;
  const [images, setImages] = useState(product.images);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  /** The list as the server has it: another tab, or an answer lost on the way, changed it. */
  const reload = () =>
    dashboardApi<{ product: { images: ProductPicture[] } }>(`${base}/products/${product.id}`)
      .then((answer) => setImages(answer.product.images))
      .catch(() => undefined);

  async function run(change: () => Promise<ProductPicture[]>, done: string) {
    setBusy(true);
    setFailure(null);
    try {
      setImages(await change());
      notifyDone(done);
      onChanged();
      return true;
    } catch (error) {
      setFailure(failureText(error, t("productPictures.failed")));
      await reload();
      return false;
    } finally {
      setBusy(false);
    }
  }

  const move = (index: number, step: -1 | 1) => {
    const ids = images.map((image) => image.id);
    return run(
      () => orderPictures(url, movedPicture(ids, index, step)),
      t("productPictures.ordered")
    );
  };
  const remove = async (id: string) => {
    if (!(await askDelete(t("productPictures.removeAsk")))) return;
    await run(() => removePicture(url, id), t("productPictures.removed"));
  };
  const upload = async () => {
    const refusal = refusePictures(files, images.length);
    if (refusal) return setFailure(refusal);
    const added = await run(
      async () => [...images, ...(await uploadPictures(url, files))],
      t("productPictures.uploaded")
    );
    if (added) setFiles([]);
  };
  return { url, images, files, setFiles, busy, failure, move, remove, upload };
}

type Pictures = ReturnType<typeof usePictures>;

function PictureTile({ pictures, index }: { pictures: Pictures; index: number }) {
  const { url, images, busy, move, remove } = pictures;
  const image = images[index]!;
  const n = index + 1;
  const button = { type: "button", variant: "outline", size: "icon", disabled: busy } as const;
  return (
    <li data-testid="product-picture" data-image={image.id} className="space-y-2">
      <div className="relative">
        <img
          loading="lazy"
          src={`${url}/${image.id}?v=card`}
          alt={t("productPictures.alt", { n })}
          className="aspect-square w-full rounded-xl bg-codiq-surface-sunken object-cover"
        />
        {index === 0 ? (
          <span className="absolute right-1.5 top-1.5">
            <Badge tone="accent" size="sm">
              {t("productPictures.first")}
            </Badge>
          </span>
        ) : null}
      </div>
      <div className="grid grid-cols-3 gap-1">
        <Button
          {...button}
          aria-label={t("productPictures.earlier", { n })}
          className="w-full"
          disabled={busy || index === 0}
          onClick={() => void move(index, -1)}
        >
          <ChevronRight />
        </Button>
        <Button
          {...button}
          aria-label={t("productPictures.later", { n })}
          className="w-full"
          disabled={busy || index === images.length - 1}
          onClick={() => void move(index, 1)}
        >
          <ChevronLeft />
        </Button>
        <Button
          {...button}
          aria-label={t("productPictures.remove", { n })}
          className="w-full text-codiq-danger"
          onClick={() => void remove(image.id)}
        >
          <Trash2 />
        </Button>
      </div>
    </li>
  );
}

export function ProductPicturesPanel(props: Props) {
  const pictures = usePictures(props);
  const { images, files, busy, failure } = pictures;
  return (
    <Card as="section" look="sm line" className="mt-3 space-y-3" data-testid="product-pictures">
      <div>
        <h4 className="flex items-center gap-2 text-sm font-bold text-codiq-text">
          {t("productForm.pictures")}
          <span className="text-xs font-normal text-codiq-text-muted">
            {t("productPictures.count", { count: images.length, max: PICTURES_MAX })}
          </span>
        </h4>
        <p className="mt-1 text-xs leading-6 text-codiq-text-muted">
          {t(images.length ? "productPictures.hint" : "productPictures.none")}
        </p>
      </div>
      {images.length ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {images.map((image, index) => (
            <PictureTile key={image.id} pictures={pictures} index={index} />
          ))}
        </ul>
      ) : null}
      {images.length < PICTURES_MAX ? (
        <PicturePicker
          label={t("productPictures.add")}
          files={files}
          onChange={pictures.setFiles}
        />
      ) : null}
      <Notice tone="danger" size="sm">
        {failure}
      </Notice>
      {files.length ? (
        <Button
          type="button"
          size="sm"
          disabled={busy}
          data-testid="product-pictures-upload"
          onClick={() => void pictures.upload()}
        >
          {t("productPictures.upload")}
        </Button>
      ) : null}
    </Card>
  );
}
