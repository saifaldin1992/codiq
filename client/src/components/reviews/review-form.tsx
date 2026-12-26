/**
 * «اكتب رأيك»: a rating he chooses himself (none is chosen for him), a few words, and the server's
 * own answer on whether he may.
 */
import { useState, type FormEvent } from "react";
import { LoaderCircle, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { arProductReviews as words } from "@/i18n/ar-product-reviews";

type Draft = { rating: number; body?: string };

function StarPicker({ rating, onPick }: { rating: number; onPick: (rating: number) => void }) {
  return (
    <fieldset className="flex items-center gap-1.5">
      <legend className="sr-only">{words.rate}</legend>
      {[1, 2, 3, 4, 5].map((star) => (
        <label key={star} className="cursor-pointer">
          <input
            type="radio"
            name="rating"
            value={star}
            checked={rating === star}
            onChange={() => onPick(star)}
            className="sr-only"
          />
          <Star
            aria-hidden="true"
            className={`h-6 w-6 ${star <= rating ? "fill-codiq-rating text-codiq-rating" : "text-codiq-rating-empty"}`}
          />
          <span className="sr-only">{words.stars.replace("{n}", String(star))}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function ReviewForm(props: {
  busy: boolean;
  /** How the last writing or withdrawing went. */
  notice: string | null;
  /** Answers whether it was published: only then is what he wrote cleared. */
  onSend: (draft: Draft) => Promise<boolean>;
}) {
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!(await props.onSend({ rating, body: body.trim() || undefined }))) return;
    setBody("");
    setRating(0);
  }
  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="space-y-2.5 rounded-2xl bg-[var(--storefront-surface)] px-4 py-3.5"
    >
      <p className="text-sm font-bold text-[var(--storefront-text)]">{words.write}</p>
      <StarPicker rating={rating} onPick={setRating} />
      <textarea
        value={body}
        onChange={(event) => setBody(event.target.value)}
        maxLength={2000}
        rows={3}
        aria-label={words.write}
        placeholder={words.hint}
        className="w-full rounded-xl border border-[var(--storefront-border)] bg-codiq-surface px-3 py-2 text-sm text-[var(--storefront-text)] outline-none focus:border-[var(--storefront-accent)]"
      />
      {props.notice ? (
        <p role="status" className="text-[13px] font-semibold text-[var(--storefront-accent)]">
          {props.notice}
        </p>
      ) : null}
      <Button
        type="submit"
        disabled={props.busy || !rating}
        className="bg-[var(--storefront-accent)] hover:bg-[var(--storefront-accent-hover)]"
      >
        {props.busy ? <LoaderCircle className="ml-1 h-4 w-4 animate-spin" /> : null}
        {words.send}
      </Button>
      <p className="text-[11px] text-[var(--storefront-muted)]">{words.who}</p>
    </form>
  );
}
