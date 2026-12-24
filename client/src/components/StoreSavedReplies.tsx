/**
 * The store's saved replies (Samsung's agents answer the everyday questions from a ready list):
 * listed, added and removed here, and offered in the composer of every conversation.
 */
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { arMessaging as words } from "@/i18n/ar-messaging";
import { Failure } from "@/messaging/MessageThread";
import type { SavedReply } from "@/messaging/Composer";
import { jsonCall } from "@/messaging/http";
import { LOCALE } from "@/lib/locale";
import { TextAreaField, TextField } from "@/components/ui/field";
import { DeleteButton } from "@/components/ui/icon-button";

export function useSavedReplies(storeSlug: string) {
  const [replies, setReplies] = useState<SavedReply[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/saved-replies`;
  const load = useCallback(
    () =>
      void jsonCall<{ replies: SavedReply[]; nextCursor: string | null }>(`${url}?limit=50`)
        .then((page) => setReplies(page.replies))
        .catch((error: Error) => setFailure(error.message)),
    [url]
  );
  useEffect(load, [load]);
  const add = (title: string, body: string) =>
    jsonCall(url, { method: "POST", body: JSON.stringify({ title, body }) })
      .then(() => {
        setFailure(null);
        load();
        return true;
      })
      .catch((error: Error) => {
        setFailure(error.message);
        return false;
      });
  const remove = async (reply: SavedReply) => {
    const sure = await askConfirm(words.askDeleteSaved.replace("{title}", () => reply.title), {
      confirmLabel: words.confirmDeleteSaved,
      destructive: true,
    });
    if (!sure) return;
    await jsonCall(`${url}/${encodeURIComponent(reply.id)}`, { method: "DELETE" })
      .then(load)
      .catch((error: Error) => setFailure(error.message));
  };
  return { replies, failure, add, remove };
}

function SavedReplyList({ saved }: { saved: ReturnType<typeof useSavedReplies> }) {
  return (
    <ul className="space-y-1.5">
      {saved.replies.map((reply) => (
        <li
          key={reply.id}
          className="flex items-start justify-between gap-2 rounded-xl border border-codiq-border p-2"
        >
          <span className="text-xs">
            <b>{reply.title}</b> — {reply.body}
          </span>
          <DeleteButton
            label={`احذف «${reply.title}»`}
            onClick={() => void saved.remove(reply)}
          />
        </li>
      ))}
    </ul>
  );
}

export function SavedRepliesManager({ saved }: { saved: ReturnType<typeof useSavedReplies> }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    if (await saved.add(title.trim(), body.trim())) {
      setTitle("");
      setBody("");
    }
    setBusy(false);
  };
  return (
    <details className="space-y-2" data-testid="saved-replies">
      <summary className="cursor-pointer text-sm font-black">
        الردود الجاهزة ({saved.replies.length.toLocaleString(LOCALE)})
      </summary>
      <SavedReplyList saved={saved} />
      <TextField
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        maxLength={60}
        placeholder="العنوان، مثل: وقت التوصيل"
        aria-label="عنوان الردّ"
        data-testid="saved-reply-title"
      />
      <TextAreaField
        value={body}
        onChange={(event) => setBody(event.target.value)}
        maxLength={2000}
        rows={2}
        placeholder="نصّ الردّ"
        aria-label="نصّ الردّ"
        data-testid="saved-reply-body"
      />
      <Button
        size="sm"
        disabled={busy || !title.trim() || !body.trim()}
        onClick={() => void add()}
        data-testid="saved-reply-add"
      >
        أضف ردّاً جاهزاً
      </Button>
      <Failure text={saved.failure} />
    </details>
  );
}
