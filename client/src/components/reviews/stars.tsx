/** The five stars, wherever a rating is drawn: the product's header, its reviews, the home page. */
import { Star } from "lucide-react";
import { arProductReviews as words } from "@/i18n/ar-product-reviews";

export function Stars({ rating, label }: { rating: number; label?: string }) {
  return (
    <span
      className="inline-flex items-center gap-0.5"
      role="img"
      aria-label={label ?? words.stars.replace("{n}", String(rating))}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          aria-hidden="true"
          className={`h-4 w-4 ${star <= rating ? "fill-codiq-rating text-codiq-rating" : "text-codiq-rating-empty"}`}
        />
      ))}
    </span>
  );
}
