/** ق-509 — where a picture used to be changed, the way to where it is changed now. */
import { Link } from "wouter";
import { arStoreLook } from "@/i18n/ar-store-look";

export function LookMoved({ storeSlug, words }: { storeSlug: string; words: "store" | "cover" }) {
  return (
    <p className="text-sm leading-7 text-codiq-text-secondary">
      {arStoreLook[`moved.${words}`]}{" "}
      <Link
        href={`/merchant/stores/${encodeURIComponent(storeSlug)}/dashboard/settings/look`}
        className="font-bold text-codiq-accent hover:underline"
      >
        {arStoreLook["moved.go"]}
      </Link>
    </p>
  );
}
