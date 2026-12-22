/** ق-386 — a row of small store faces to swipe through: a category's stores, a mall's. */
import { Store } from "lucide-react";
import { Link } from "wouter";
import { IconTile } from "@/components/ui/icon-tile";

type Face = { slug: string; name: string; logoUrl: string | null };

export function StoreStrip(props: { title: string; stores: Face[]; testId?: string }) {
  return (
    <section className="space-y-2" data-testid={props.testId}>
      <h2 className="text-sm font-black text-codiq-text">{props.title}</h2>
      <div className="-mx-4 flex gap-3 overflow-x-auto px-4 [scrollbar-width:none]">
        {props.stores.map((store) => (
          <Link
            key={store.slug}
            href={`/s/${encodeURIComponent(store.slug)}`}
            className="flex w-20 shrink-0 flex-col items-center gap-1 text-center"
          >
            {store.logoUrl ? (
              <img
                src={store.logoUrl}
                alt=""
                loading="lazy"
                className="h-14 w-14 rounded-2xl bg-codiq-surface object-cover shadow-sm"
              />
            ) : (
              <IconTile icon={Store} size="lg" />
            )}
            <span className="line-clamp-2 text-[10px] font-semibold text-codiq-text-secondary">
              {store.name}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
