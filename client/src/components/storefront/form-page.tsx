/** A page of the store that is one form: the way back, and what it is over its fields. */
import type { ReactNode } from "react";
import { ArrowRight, type LucideIcon } from "lucide-react";
import { Link } from "wouter";
import { arFormPage } from "@/i18n/ar-form-page";

interface FormPageProps {
  slug: string;
  icon: LucideIcon;
  /** The page's kind, its title, and what it is for. */
  words: { kind: string; title: string; lead: string };
  children: ReactNode;
}

export function FormPage({ slug, icon: Icon, words, children }: FormPageProps) {
  return (
    <>
      <Link
        href={`/store/${slug}`}
        className="inline-flex items-center gap-2 text-sm font-bold text-codiq-text-secondary hover:text-codiq-accent"
      >
        <ArrowRight className="h-4 w-4" />
        {arFormPage.back}
      </Link>
      <div className="mt-5 overflow-hidden rounded-[30px] border border-codiq-border bg-codiq-surface shadow-[0_18px_48px_color-mix(in_srgb,var(--codiq-shade)_8%,transparent)]">
        <div className="bg-codiq-accent-soft px-6 py-7 sm:px-9">
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-codiq-accent text-codiq-on-fill">
            <Icon className="h-5 w-5" />
          </div>
          <p className="mt-5 text-sm font-bold text-codiq-accent">{words.kind}</p>
          <h1 className="mt-1 text-3xl font-black text-codiq-accent-strong">{words.title}</h1>
          <p className="mt-2 text-sm leading-6 text-codiq-text-muted">{words.lead}</p>
        </div>
        {children}
      </div>
    </>
  );
}
