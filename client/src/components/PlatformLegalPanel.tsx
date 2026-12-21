/**
 * «الشروط والخصوصية» — the owner edits the platform's terms of use, privacy policy and
 * merchant terms. Each save publishes a NEW version (the old ones stay readable at
 * /legal/<page>?version=N) and lands in the platform audit log. brand.manage.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Eye, LoaderCircle, PencilLine, RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dashboardApi } from "@/lib/dashboard-api";
import { LegalText } from "@/components/legal/LegalText";
import { LEGAL_PAGES, legalPath, type LegalDocument, type LegalKind } from "@/lib/legal-pages";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { LOCALE } from "@/lib/locale";
import { LoadingSkeleton } from "@/components/ui/skeleton";

type Version = {
  id: string;
  version: number;
  title: string;
  authorLabel: string;
  publishedAt: string;
};
type Slug = (typeof LEGAL_PAGES)[number]["slug"];
type AdminDoc = {
  current: LegalDocument;
  defaultText: { title: string; body: string };
  versions: Version[];
};

const field =
  "w-full rounded-xl border border-codiq-border bg-codiq-surface " +
  "px-3 py-2 text-sm " +
  "outline-none focus:border-codiq-accent";
const INTRO = [
  "نصوص مبدئية مكتوبة للعراق. املأ ما بين [ ] (اسم الشركة، رقم التسجيل، المحافظة،",
  "وسائل التواصل) ويُستحسن أن يراجعها محامٍ قبل الإطلاق.",
  "كل حفظ ينشر نسخة جديدة وتبقى السابقة محفوظة.",
].join(" ");
const statusRow =
  "flex flex-wrap items-center justify-between gap-2 text-xs text-codiq-text-secondary";
const box = "max-h-[560px] overflow-y-auto rounded-xl border border-codiq-border p-4";
const LEAVE_UNSAVED = "في هذه الصفحة تعديلات لم تُنشر، وتضيع إن انتقلت. أتنتقل؟";
const dateText = (iso: string) =>
  new Date(iso).toLocaleString(LOCALE, { dateStyle: "medium", timeStyle: "short" });

/** Whether the open editor holds unpublished edits; a reload or a closed tab asks first. */
function useUnsavedGuard() {
  const dirty = useRef(false);
  const markDirty = useCallback((value: boolean) => {
    dirty.current = value;
  }, []);
  useEffect(() => {
    const ask = (event: BeforeUnloadEvent) => dirty.current && event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, []);
  return { dirty, markDirty };
}

export function PlatformLegalPanel() {
  const [docs, setDocs] = useState<AdminDoc[] | null>(null);
  const [kind, setKind] = useState<LegalKind>("terms");
  const [error, setError] = useState<string | null>(null);
  // Unsaved edits in the open tab: switching tabs remounts the editor and drops them.
  const { dirty, markDirty } = useUnsavedGuard();

  const load = useCallback(async () => {
    try {
      setDocs((await dashboardApi<{ documents: AdminDoc[] }>("/api/platform/legal")).documents);
      setError(null);
    } catch (caught) {
      setError((caught as Error).message);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const doc = docs?.find((entry) => entry.current.kind === kind);
  return (
    <div className="max-w-[1030px] space-y-4" data-testid="platform-legal">
      <header>
        <h1 className="text-xl font-bold text-codiq-text">الشروط والخصوصية</h1>
        <p className="mt-1 text-sm leading-7 text-codiq-text-secondary">{INTRO}</p>
      </header>
      <LegalTabs
        kind={kind}
        onPick={async (next) => {
          if (dirty.current && !(await askConfirm(LEAVE_UNSAVED, { confirmLabel: "انتقال" })))
            return;
          dirty.current = false;
          setKind(next);
        }}
      />
      {error ? <p className="text-sm text-codiq-danger">{error}</p> : null}
      {!docs ? (
        error ? null : (
          <LoadingSkeleton />
        )
      ) : doc ? (
        <LegalEditor key={kind} doc={doc} onPublished={load} onDirty={markDirty} />
      ) : null}
    </div>
  );
}

function LegalTabs({ kind, onPick }: { kind: LegalKind; onPick: (kind: LegalKind) => void }) {
  return (
    <nav className="flex flex-wrap gap-2">
      {LEGAL_PAGES.map((page) => (
        <button
          key={page.kind}
          type="button"
          onClick={() => page.kind !== kind && onPick(page.kind)}
          data-testid={`legal-tab-${page.slug}`}
          className={`rounded-full px-4 py-2 text-sm font-bold ${
            kind === page.kind
              ? "bg-codiq-accent text-codiq-on-fill"
              : "bg-codiq-surface text-codiq-text shadow-sm"
          }`}
        >
          {page.label}
        </button>
      ))}
    </nav>
  );
}

/** Publishes a new version; what was published stays known even if the reload after it fails. */
function usePublish(kind: LegalKind, onPublished: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [published, setPublished] = useState<LegalDocument | null>(null);
  async function publish(title: string, body: string) {
    const question = `نشر نسخة جديدة من «${title}»؟ ستظهر للجميع فوراً.`;
    if (!(await askConfirm(question, { confirmLabel: "نشر" }))) return;
    setBusy(true);
    setNotice(null);
    try {
      const saved = await dashboardApi<LegalDocument>(`/api/platform/legal/${kind}`, {
        method: "PUT",
        body: JSON.stringify({ title, body }),
      });
      setPublished(saved);
      setNotice({ ok: true, text: `نُشرت النسخة ${saved.version}.` });
      await onPublished();
    } catch (caught) {
      setNotice({ ok: false, text: (caught as Error).message });
    } finally {
      setBusy(false);
    }
  }
  return { busy, notice, published, publish };
}

function LegalEditor(props: {
  doc: AdminDoc;
  onPublished: () => Promise<void>;
  onDirty: (dirty: boolean) => void;
}) {
  const { doc, onPublished, onDirty } = props;
  const page = LEGAL_PAGES.find((entry) => entry.kind === doc.current.kind)!;
  const [title, setTitle] = useState(doc.current.title);
  const [body, setBody] = useState(doc.current.body);
  const [preview, setPreview] = useState(false);
  const { busy, notice, published, publish } = usePublish(page.kind, onPublished);
  // What was just published is the baseline even if the reload after it failed.
  const base = published ?? doc.current;
  // The server trims what it stores, so an untrimmed copy is not a change.
  const changed = title.trim() !== base.title || body.trim() !== base.body;
  useEffect(() => onDirty(changed), [changed, onDirty]);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
      <section className="space-y-3 rounded-3xl bg-codiq-surface p-5 shadow-sm">
        <EditorStatus current={doc.current} slug={page.slug} />
        <input
          className={field}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          aria-label="العنوان"
          data-testid="legal-title"
        />
        <BodyField body={body} preview={preview} onChange={setBody} />
        <Notice notice={notice} />
        <EditorActions
          busy={busy}
          canPublish={changed || (doc.current.isDefault && !published)}
          preview={preview}
          onPublish={() => void publish(title, body)}
          onTogglePreview={() => setPreview(!preview)}
          onRestore={() => {
            setTitle(doc.defaultText.title);
            setBody(doc.defaultText.body);
          }}
        />
      </section>
      <VersionList slug={page.slug} versions={doc.versions} />
    </div>
  );
}

function VersionList({ slug, versions }: { slug: string; versions: Version[] }) {
  return (
    <aside
      className="rounded-3xl bg-codiq-surface p-5 shadow-sm"
      data-testid="legal-versions"
    >
      <h2 className="text-sm font-bold text-codiq-text">النسخ المنشورة</h2>
      {versions.length ? (
        <ul className="mt-3 space-y-2 text-xs text-codiq-text-secondary">
          {versions.map((row) => (
            <li key={row.id} className="rounded-xl bg-codiq-canvas p-2.5">
              <a
                href={`/legal/${slug}?version=${row.version}`}
                target="_blank"
                rel="noreferrer"
                className="font-bold text-codiq-accent"
              >
                النسخة {row.version}
              </a>
              <p className="mt-0.5">{dateText(row.publishedAt)}</p>
              <p>{row.authorLabel}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-xs text-codiq-text-muted">
          لا نسخ بعد — يُعرض النص المبدئي.
        </p>
      )}
    </aside>
  );
}

function EditorStatus({ current, slug }: { current: LegalDocument; slug: Slug }) {
  return (
    <div className={statusRow}>
      <span>
        {current.isDefault
          ? "يُعرض الآن النص المبدئي — لم تُنشر أي نسخة بعد."
          : `المنشور الآن: النسخة ${current.version}`}
      </span>
      <a
        href={legalPath(slug)}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 font-bold text-codiq-accent"
      >
        الصفحة العامة <ExternalLink className="h-3.5 w-3.5" />
      </a>
    </div>
  );
}

function EditorActions(props: {
  busy: boolean;
  canPublish: boolean;
  preview: boolean;
  onPublish: () => void;
  onTogglePreview: () => void;
  onRestore: () => void;
}) {
  const { busy, canPublish, preview, onPublish, onTogglePreview, onRestore } = props;
  return (
    <div className="flex flex-wrap gap-2">
      <Button onClick={onPublish} disabled={busy || !canPublish} data-testid="legal-publish">
        {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        نشر نسخة جديدة
      </Button>
      <Button variant="outline" onClick={onTogglePreview}>
        {preview ? <PencilLine className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        {preview ? "تحرير" : "معاينة"}
      </Button>
      <Button variant="ghost" onClick={onRestore}>
        <RotateCcw className="h-4 w-4" /> استرجاع النص المبدئي
      </Button>
    </div>
  );
}

function BodyField(props: { body: string; preview: boolean; onChange: (body: string) => void }) {
  const { body, preview, onChange } = props;
  const unfilled = (body.match(/\[[^\]\n]{2,60}\]/g) ?? []).length;
  return (
    <>
      {preview ? (
        <div className={box}>
          <LegalText text={body} />
        </div>
      ) : (
        <textarea
          className={`${field} min-h-[460px] font-[inherit] leading-7`}
          value={body}
          onChange={(event) => onChange(event.target.value)}
          aria-label="النص"
          data-testid="legal-body"
        />
      )}
      <p className="text-xs leading-6 text-codiq-text-muted">
        سطر يبدأ بـ «## » عنوان قسم، و«- » بند في قائمة، والنص بين ** ** يظهر عريضاً.
        {unfilled ? ` بقي ${unfilled} موضعاً بين [ ] لم يُملأ.` : ""}
      </p>
    </>
  );
}

function Notice({ notice }: { notice: { ok: boolean; text: string } | null }) {
  if (!notice) return null;
  const tone = notice.ok ? "text-codiq-success" : "text-codiq-danger";
  return <p className={`text-sm ${tone}`}>{notice.text}</p>;
}
