/**
 * ق-492 — choosing a file, in Arabic whatever language the browser is in: the browser's own field
 * lies over the box unseen, so it opens, sends and refuses as it always did.
 */
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { FileUp } from "lucide-react";
import { arFileField as words } from "@/i18n/ar-file-field";
import { cn } from "@/lib/utils";
import { boxLook, fieldLook } from "./field";

export function FileField({ className, onChange, ...rest }: Omit<ComponentProps<"input">, "type">) {
  const [names, setNames] = useState("");
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const form = box.current?.closest("form");
    const empty = () => setNames("");
    form?.addEventListener("reset", empty);
    return () => form?.removeEventListener("reset", empty);
  }, []);
  return (
    <span
      ref={box}
      className={cn(
        fieldLook("md", "relative flex items-center gap-2 font-semibold"),
        boxLook,
        className
      )}
    >
      <input
        {...rest}
        type="file"
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        onChange={(event) => {
          onChange?.(event);
          // A handler that took the files and emptied the field leaves nothing to name.
          const chosen = Array.from(event.target.files ?? [], (file) => file.name);
          setNames(chosen.join(words.and));
        }}
      />
      <FileUp className="h-4 w-4 shrink-0" />
      <bdi className="truncate" aria-hidden="true">
        {names || words.pick}
      </bdi>
    </span>
  );
}
