import { useEffect, useState } from "react";
import { Link, useParams, useSearch } from "wouter";

import { LegalText } from "@/components/legal/LegalText";
import { LEGAL_PAGES, legalPath, type LegalDocument } from "@/lib/legal-pages";
import { LOCALE } from "@/lib/locale";
import { LoadingSkeleton } from "@/components/ui/skeleton";
import { t } from "@/i18n";
import { Notice } from "@/components/ui/notice";
import { Card } from "@/components/ui/card";

type LegalPageEntry = (typeof LEGAL_PAGES)[number];

/** The version asked for of one page; a late answer for a page he left is dropped. */
function useLegalDocument(page: LegalPageEntry | undefined, version: string | null) {
  const [doc, setDoc] = useState<LegalDocument | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!page) return;
    let alive = true;
    setDoc(null);
    setError(null);
    // Until this version answers, the tab names the page — not the version shown before it.
    document.title = page.label;
    const query = version ? `?version=${encodeURIComponent(version)}` : "";
    fetch(`/api/legal/${page.kind}${query}`)
      .then(async (response) => {
        const payload = (await response.json().catch(() => null)) as LegalDocument | null;
        if (!alive) return;
        if (!response.ok || !payload?.body) {
          setError(
            (payload as { error?: { message?: string } } | null)?.error?.message ??
              "تعذّر تحميل الصفحة."
          );
          return;
        }
        setDoc(payload);
        document.title = payload.title;
      })
      .catch(() => alive && setError("تعذّر الاتصال بالخادم."));
    // A late answer for the page he left must not replace the one he is on.
    return () => {
      alive = false;
    };
  }, [page, version]);
  return { doc, error };
}

/**
 * The platform's terms of use, privacy policy and merchant terms — public, session-less,
 * outside every shell. The text is the owner's latest published version (or the built-in
 * default before his first); `?version=N` shows an earlier one.
 */
export default function LegalPage() {
  const { slug } = useParams<{ slug: string }>();
  const page = LEGAL_PAGES.find((entry) => entry.slug === slug);
  // `?version=N` is part of the page: a link to the same page without it shows the latest.
  const version = new URLSearchParams(useSearch()).get("version");
  const { doc, error } = useLegalDocument(page, version);

  if (!page) return <Shell>هذه الصفحة غير موجودة.</Shell>;
  return (
    <Shell>
      {error ? (
        <Notice tone="danger">{error}</Notice>
      ) : !doc ? (
        <LoadingSkeleton label={t("loading.page")} shape="lines" />
      ) : (
        <article>
          <h1 className="text-2xl font-bold text-codiq-text">{doc.title}</h1>
          {doc.publishedAt ? (
            <p className="mt-1 text-xs text-codiq-text-muted">
              النسخة {doc.version} — نُشرت{" "}
              {new Date(doc.publishedAt).toLocaleDateString(LOCALE, { dateStyle: "long" })}
            </p>
          ) : null}
          <div className="mt-6">
            <LegalText text={doc.body} />
          </div>
        </article>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-codiq-canvas px-4 py-10">
      <Card look="xl" className="mx-auto max-w-3xl">
        <nav className="mb-6 flex flex-wrap gap-x-4 gap-y-2 text-sm">
          <Link href="/" className="font-semibold text-codiq-accent">
            الرئيسية
          </Link>
          {LEGAL_PAGES.map((entry) => (
            <Link
              key={entry.slug}
              href={legalPath(entry.slug)}
              className="text-codiq-text-secondary"
            >
              {entry.label}
            </Link>
          ))}
        </nav>
        {children}
      </Card>
    </main>
  );
}
