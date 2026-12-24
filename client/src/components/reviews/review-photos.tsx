/**
 * Ideas study س-6 — a review's photos under its text. Anyone sees them (none while the merchant
 * hides the review); its author adds up to three and removes his own. The merchant's review
 * queue shows the same strip, read-only, so he judges the photos with the words.
 */
import { useState } from "react";
import { ImagePlus, LoaderCircle, X } from "lucide-react";
import { storefrontRequest } from "@/lib/storefront-api";
import { numberFormat } from "@/lib/locale";
import { arReviewPhotos as words } from "@/i18n/ar-review-photos";
import { askFirst } from "@/components/ui/confirm-dialog";
import { Notice } from "@/components/ui/notice";

export type ReviewPhoto = { id: string };
const MAX = 3;
const base = (slug: string) => `/api/store/${encodeURIComponent(slug)}`;

type ThumbProps = { slug: string; photo: ReviewPhoto; n: number; busy: boolean };
function Thumb(props: ThumbProps & { onRemove?: () => void }) {
  const src = `${base(props.slug)}/reviews/photos/${props.photo.id}`;
  return (
    <span className="relative">
      <a href={src} target="_blank" rel="noreferrer">
        <img
          src={src}
          alt={words.open.replace("{n}", numberFormat.format(props.n))}
          loading="lazy"
          className="h-20 w-20 rounded-xl border border-codiq-border object-cover"
        />
      </a>
      {props.onRemove ? (
        <button
          type="button"
          disabled={props.busy}
          aria-label={words.remove}
          data-testid="review-photo-remove"
          onClick={props.onRemove}
          className="absolute -left-1.5 -top-1.5 rounded-full bg-codiq-surface p-0.5 shadow"
        >
          <X className="h-3.5 w-3.5" aria-hidden />
        </button>
      ) : null}
    </span>
  );
}

function AddTile({ busy, onFile }: { busy: boolean; onFile: (file: File) => void }) {
  return (
    <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[var(--storefront-border)] text-[11px] font-bold text-[var(--storefront-muted)]">
      {busy ? (
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
      ) : (
        <ImagePlus className="h-5 w-5" aria-hidden />
      )}
      {words.add}
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        disabled={busy}
        data-testid="review-photo-input"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onFile(file);
        }}
      />
    </label>
  );
}

export function ReviewPhotos(props: {
  slug: string;
  productId: string;
  review: { mine: boolean; photos?: ReviewPhoto[] };
  load: () => Promise<void>;
}) {
  const { slug, productId, load } = props;
  const { mine } = props.review;
  const photos = props.review.photos ?? [];
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function run(url: string, init: RequestInit, fallback: string) {
    setBusy(true);
    setFailure(null);
    try {
      await storefrontRequest(url, init);
      await load();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : fallback);
    } finally {
      setBusy(false);
    }
  }
  const add = (file: File) => {
    const form = new FormData();
    form.append("image", file);
    const url = `${base(slug)}/products/${encodeURIComponent(productId)}/reviews/mine/photos`;
    void run(url, { method: "POST", body: form }, words.uploadFailed);
  };
  const remove = async (id: string) => {
    if (!(await askFirst("myPhoto"))) return;
    await run(`${base(slug)}/reviews/mine/photos/${id}`, { method: "DELETE" }, words.removeFailed);
  };

  if (!photos.length && !mine) return null;
  const room = mine && photos.length < MAX;
  return (
    <div className="mt-2 space-y-1.5" data-testid="review-photos">
      <div className="flex flex-wrap gap-2">
        {photos.map((photo, index) => (
          <Thumb
            key={photo.id}
            {...{ slug, photo, busy }}
            n={index + 1}
            onRemove={mine ? () => void remove(photo.id) : undefined}
          />
        ))}
        {room ? <AddTile busy={busy} onFile={add} /> : null}
      </div>
      {room ? (
        <p className="text-[11px] text-[var(--storefront-muted)]">
          {words.hint.replace("{max}", numberFormat.format(MAX))}
        </p>
      ) : null}
      <Notice tone="danger" size="sm">{failure}</Notice>
    </div>
  );
}
