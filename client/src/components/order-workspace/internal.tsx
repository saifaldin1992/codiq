/**
 * The orders workspace — internal. Split verbatim from OrderWorkspace.tsx (review batch 7, ت-٢);
 * OrderWorkspace.tsx re-exports what it always exported.
 */
import { useState, useCallback, useEffect } from "react";
import { MessageSquareText, Tag, X, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import {
  type Scope,
  type OrderNote,
  basePath,
  api,
  errorMessage,
  ORDER_TAGS_MAX_COUNT,
  ORDER_TAG_MAX_LENGTH,
  labelForActor,
  formatDate,
  ORDER_NOTE_MAX_LENGTH,
} from "./shared";
import { addCreated, appendPage } from "@/lib/oldest-first-list";

/**
 * MD-1 «ملاحظات ووسوم داخلية على الطلب» — merchant-side only.
 *
 * Both surfaces read and write exclusively through the merchant order routes
 * (`orders.view` to read, `orders.update` to write). Nothing here is ever
 * rendered on a storefront page, and the payloads that feed the customer order
 * views do not carry notes or tags at all.
 */
export function OrderInternalPanel({
  scope,
  orderId,
}: {
  scope: Extract<Scope, { kind: "merchant" }>;
  orderId: string;
}) {
  const [notes, setNotes] = useState<OrderNote[]>([]);
  // 20-2: nothing caps how many notes a store writes on one order, and this
  // used to read all of them. A long-running dispute is exactly the order that
  // accumulates them.
  const [notesCursor, setNotesCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [draftNote, setDraftNote] = useState("");
  const [draftTag, setDraftTag] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const base = `${basePath(scope)}/${orderId}`;

  const load = useCallback(
    async (cursor?: string) => {
      if (cursor) setLoadingMore(true);
      else setLoading(true);
      try {
        const query = new URLSearchParams({ limit: "50" });
        if (cursor) query.set("cursor", cursor);
        const [noteData, tagData] = await Promise.all([
          api<{ notes: OrderNote[]; nextCursor: string | null }>(
            `${base}/notes?${query.toString()}`
          ),
          api<{ tags: string[] }>(`${base}/tags`),
        ]);
        setNotes((current) => (cursor ? appendPage(current, noteData.notes) : noteData.notes));
        setNotesCursor(noteData.nextCursor);
        setTags(tagData.tags);
        setFailure(null);
      } catch (error) {
        setFailure(errorMessage(error));
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [base]
  );
  useEffect(() => {
    void load();
  }, [load]);

  // Every action clears the previous confirmation first, so a stale «حُفظت
  // الوسوم» can never sit under the result of the action that followed it.
  async function addNote() {
    const body = draftNote.trim();
    if (!body) return;
    setBusy(true);
    setNotice(null);
    try {
      const created = await api<{ note: OrderNote }>(`${base}/notes`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body }),
      });
      // Review batch 7, ت-٨: with later pages unread, the note arrives with its page.
      setNotes((current) => addCreated(current, created.note, notesCursor !== null));
      setDraftNote("");
      setFailure(null);
      setNotice("أُضيفت الملاحظة الداخلية.");
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function saveTags(next: string[]) {
    setBusy(true);
    setNotice(null);
    try {
      const saved = await api<{ tags: string[] }>(`${base}/tags`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tags: next }),
      });
      setTags(saved.tags);
      setFailure(null);
      setNotice("حُفظت الوسوم الداخلية.");
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function addTag() {
    const tag = draftTag.trim().replace(/\s+/g, " ");
    if (!tag) return;
    if (
      tags.some(
        (existing) => existing.toLocaleLowerCase("ar-IQ") === tag.toLocaleLowerCase("ar-IQ")
      )
    ) {
      setDraftTag("");
      return;
    }
    if (tags.length >= ORDER_TAGS_MAX_COUNT) {
      setFailure(`الحد الأقصى ${ORDER_TAGS_MAX_COUNT} وسوم لكل طلب.`);
      return;
    }
    setDraftTag("");
    void saveTags([...tags, tag]);
  }

  return (
    <section
      data-testid="order-internal-panel"
      className="rounded-[24px] bg-[var(--codiq-surface)] p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquareText className="h-4 w-4 text-[var(--codiq-accent)]" />
          <h3 className="text-base font-bold text-[var(--codiq-text)]">ملاحظات ووسوم داخلية</h3>
        </div>
        <span className="rounded-full bg-[var(--codiq-neutral-soft)] px-2.5 py-1 text-[10px] font-bold text-[var(--codiq-text-muted)]">
          داخلي — لا يظهر للزبون
        </span>
      </div>
      {failure ? (
        <p className="mt-3 rounded-2xl bg-[var(--codiq-danger-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--codiq-danger)]">
          {failure}
        </p>
      ) : null}
      {notice && !failure ? (
        <p
          data-testid="order-internal-notice"
          className="mt-3 rounded-2xl bg-[var(--codiq-success-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--codiq-success)]"
        >
          {notice}
        </p>
      ) : null}

      <div className="mt-4 rounded-[20px] border border-[var(--codiq-border)] bg-[var(--codiq-surface-sunken)] p-4">
        <div className="flex items-center gap-2">
          <Tag className="h-3.5 w-3.5 text-[var(--codiq-text-secondary)]" />
          <p className="text-xs font-bold text-[var(--codiq-text-secondary)]">
            الوسوم ({tags.length}/{ORDER_TAGS_MAX_COUNT})
          </p>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5" data-testid="order-tag-chips">
          {tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--codiq-neutral-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--codiq-text-secondary)]"
            >
              {tag}
              <button
                type="button"
                disabled={busy}
                aria-label={`إزالة الوسم ${tag}`}
                data-testid={`order-tag-remove-${tag}`}
                onClick={() => void saveTags(tags.filter((entry) => entry !== tag))}
                className="text-[var(--codiq-text-muted)] transition hover:text-[var(--codiq-danger)]"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          {!tags.length ? (
            <span className="text-[11px] text-[var(--codiq-text-muted)]">لا توجد وسوم بعد.</span>
          ) : null}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            value={draftTag}
            maxLength={ORDER_TAG_MAX_LENGTH}
            aria-label="وسم داخلي جديد"
            data-testid="order-tag-input"
            onChange={(event) => setDraftTag(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addTag();
              }
            }}
            placeholder={`حتى ${ORDER_TAG_MAX_LENGTH} حرفاً`}
            className="w-48 rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-2 text-xs text-[var(--codiq-text)] outline-none focus:border-[var(--codiq-accent)]"
          />
          <Button
            type="button"
            size="sm"
            disabled={busy || !draftTag.trim() || tags.length >= ORDER_TAGS_MAX_COUNT}
            data-testid="order-tag-add"
            onClick={addTag}
            className="rounded-xl bg-[#39507A] hover:bg-[#2E4265]"
          >
            إضافة وسم
          </Button>
        </div>
      </div>

      <div className="mt-4">
        {loading ? (
          <p className="text-sm text-[var(--codiq-text-muted)]">
            <LoaderCircle className="ml-1 inline h-4 w-4 animate-spin" />
            جارٍ تحميل الملاحظات…
          </p>
        ) : (
          <div className="space-y-2.5" data-testid="order-notes-thread">
            {notes.map((note) => (
              <article
                key={note.id}
                className="rounded-2xl border border-[var(--codiq-border)] bg-[var(--codiq-surface-sunken)] px-3.5 py-3"
              >
                <p className="text-[11px] font-bold text-[var(--codiq-text-muted)]">
                  {note.authorName
                    ? `${note.authorName} · ${labelForActor(note.authorKind)}`
                    : labelForActor(note.authorKind)}{" "}
                  · {formatDate(note.createdAt)}
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[var(--codiq-text-secondary)]">
                  {note.body}
                </p>
              </article>
            ))}
            {!notes.length ? (
              <p className="text-sm text-[#7A879A]">لا توجد ملاحظات داخلية على هذا الطلب بعد.</p>
            ) : null}
            <LoadMoreButton
              cursor={notesCursor}
              busy={loadingMore}
              onLoad={(cursor) => void load(cursor)}
              testId="order-notes-more"
            />
          </div>
        )}
        <div className="mt-3">
          <textarea
            value={draftNote}
            onChange={(event) => setDraftNote(event.target.value)}
            maxLength={ORDER_NOTE_MAX_LENGTH}
            rows={2}
            aria-label="ملاحظة داخلية جديدة"
            data-testid="order-note-input"
            placeholder="تظهر لك ولطاقم المتجر فقط."
            className="w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-2.5 text-sm text-[var(--codiq-text)] outline-none focus:border-[var(--codiq-accent)] focus:ring-4 focus:ring-[var(--codiq-accent)]/10"
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--codiq-text-muted)]">
              {draftNote.length}/{ORDER_NOTE_MAX_LENGTH}
            </span>
            <Button
              type="button"
              size="sm"
              disabled={busy || !draftNote.trim()}
              data-testid="order-note-add"
              onClick={() => void addNote()}
              className="rounded-xl bg-[var(--codiq-accent)] hover:bg-[var(--codiq-accent-hover)]"
            >
              {busy ? <LoaderCircle className="ml-1 h-3.5 w-3.5 animate-spin" /> : null}إضافة ملاحظة
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
