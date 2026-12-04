import { useEffect, useState } from "react";
import { Link, useParams } from "wouter";
import { LoaderCircle } from "lucide-react";
import { LegalText } from "@/components/legal/LegalText";
import { LEGAL_PAGES, legalPath, type LegalDocument } from "@/lib/legal-pages";

/**
 * The platform's terms of use, privacy policy and merchant terms — public, session-less,
 * outside every shell. The text is the owner's latest published version (or the built-in
 * default before his first); `?version=N` shows an earlier one.
 */
export default function LegalPage() {
  const { slug } = useParams<{ slug: string }>();
  const page = LEGAL_PAGES.find((entry) => entry.slug === slug);
  const [doc, setDoc] = useState<LegalDocument | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!page) return;
    setDoc(null);
    setError(null);
    const version = new URLSearchParams(window.location.search).get("version");
    const query = version ? `?version=${encodeURIComponent(version)}` : "";
    fetch(`/api/legal/${page.kind}${query}`)
      .then(async (response) => {
        const payload = await response.json().catch(() => null);
        if (!response.ok) throw new Error(payload?.error?.message ?? "تعذّر تحميل الصفحة.");
        setDoc(payload as LegalDocument);
        document.title = (payload as LegalDocument).title;
      })
      .catch((caught) =>
        setError(caught instanceof TypeError ? "تعذّر الاتصال بالخادم." : String(caught.message))
      );
  }, [page]);

  if (!page) return <Shell>هذه الصفحة غير موجودة.</Shell>;
  return (
    <Shell>
      {error ? (
        <p className="text-[var(--codiq-danger)]">{error}</p>
      ) : !doc ? (
        <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-[var(--codiq-text-muted)]" />
      ) : (
        <article>
          <h1 className="text-2xl font-bold text-[var(--codiq-text)]">{doc.title}</h1>
          {doc.publishedAt ? (
            <p className="mt-1 text-xs text-[var(--codiq-text-muted)]">
              النسخة {doc.version} — نُشرت{" "}
              {new Date(doc.publishedAt).toLocaleDateString("ar-IQ", { dateStyle: "long" })}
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
    <main dir="rtl" className="min-h-screen bg-[var(--codiq-canvas)] px-4 py-10">
      <div className="mx-auto max-w-3xl rounded-3xl bg-[var(--codiq-surface)] p-6 shadow-sm sm:p-10">
        <nav className="mb-6 flex flex-wrap gap-x-4 gap-y-2 text-sm">
          <Link href="/" className="font-semibold text-[var(--codiq-accent)]">
            الرئيسية
          </Link>
          {LEGAL_PAGES.map((entry) => (
            <Link
              key={entry.slug}
              href={legalPath(entry.slug)}
              className="text-[var(--codiq-text-secondary)]"
            >
              {entry.label}
            </Link>
          ))}
        </nav>
        {children}
      </div>
    </main>
  );
}
