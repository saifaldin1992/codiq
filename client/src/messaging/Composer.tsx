/**
 * The box a message is written in, for every conversation. What was typed stays until it is sent;
 * a ready answer is added after it, never in its place (ق-484).
 */
import { useState } from "react";
import { LoaderCircle, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SelectField, TextAreaField } from "@/components/ui/field";
import { arMessaging as words } from "@/i18n/ar-messaging";

export type SavedReply = { id: string; title: string; body: string };

function SavedPicker(props: { replies: SavedReply[]; onPick: (body: string) => void }) {
  return (
    <SelectField
      value=""
      onChange={(event) => {
        const picked = props.replies.find((reply) => reply.id === event.target.value);
        if (picked) props.onPick(picked.body);
      }}
      aria-label={words.saved}
      fieldSize="sm"
      data-testid="message-saved-reply"
    >
      <option value="">{words.pickSaved}</option>
      {props.replies.map((reply) => (
        <option key={reply.id} value={reply.id}>
          {reply.title}
        </option>
      ))}
    </SelectField>
  );
}

export function Composer(props: {
  /** Resolves true once the message is in the conversation. */
  onSend: (body: string) => Promise<boolean>;
  testId: string;
  maxLength: number;
  placeholder?: string;
  blocked?: boolean;
  savedReplies?: SavedReply[];
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    // What he typed while it was on its way is the start of the next one.
    if (await props.onSend(text.trim()))
      setText((now) => (now.startsWith(text) ? now.slice(text.length).trimStart() : now));
    setBusy(false);
  };
  const add = (body: string) =>
    setText((typed) => (typed.trim() ? `${typed.trimEnd()}\n${body}` : body));
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {props.savedReplies?.length ? (
        <SavedPicker replies={props.savedReplies} onPick={add} />
      ) : null}
      <TextAreaField
        value={text}
        onChange={(event) => setText(event.target.value)}
        disabled={props.blocked}
        maxLength={props.maxLength}
        rows={2}
        placeholder={props.blocked ? words.blocked : (props.placeholder ?? words.write)}
        aria-label={props.placeholder ?? words.yours}
        className="min-w-0 flex-1 resize-none"
        data-testid={`${props.testId}-input`}
      />
      <Button
        size="icon"
        type="submit"
        disabled={props.blocked || busy || !text.trim()}
        aria-label={words.send}
        data-testid={`${props.testId}-send`}
      >
        {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
      </Button>
    </form>
  );
}
