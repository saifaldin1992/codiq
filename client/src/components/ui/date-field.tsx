/**
 * ق-492 — a day, a month or an hour, written in Arabic whatever language the browser is in. The
 * browser's own field stays underneath: it opens the calendar, keeps its limits and sends its
 * value. Its text shows only while someone types into it with a keyboard.
 */
import { useEffect, useRef, useState, type ComponentProps, type ElementType } from "react";
import { CalendarDays, Clock } from "lucide-react";
import { arDayField as words } from "@/i18n/ar-day-field";
import { dayForDisplay, fromBaghdadInput } from "@/lib/baghdad-time";
import { clock, LOCALE } from "@/lib/locale";
import { cn } from "@/lib/utils";
import { TextField } from "./field";

type Kind = "date" | "datetime-local" | "month" | "time";

/** «٩ كانون الأول ٢٠٢٦», or without the day. */
const inWords = (day: string, whole: boolean) =>
  dayForDisplay(day).toLocaleDateString(LOCALE, {
    day: whole ? "numeric" : undefined,
    month: "long",
    year: "numeric",
  });

function inArabic(kind: Kind, value: string): string {
  if (!value) return kind === "time" ? words.pickHour : words.pickDay;
  if (kind === "month") return inWords(value, false);
  const day = inWords(value.slice(0, 10), true);
  if (kind === "date") return day;
  const at = kind === "time" ? `2000-01-01T${value.slice(0, 5)}` : value.slice(0, 16);
  const hour = clock(fromBaghdadInput(at));
  return kind === "time" ? hour : day + words.and + hour;
}

/** What an uncontrolled field holds: its first value again when its form is emptied. */
function useOwnValue(first: string) {
  const [own, setOwn] = useState(first);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const form = input.current?.form;
    const back = () => setOwn(first);
    form?.addEventListener("reset", back);
    return () => form?.removeEventListener("reset", back);
  }, [first]);
  return { own, setOwn, input };
}

/** The calendar opens from anywhere on the field; a phone opens its own on the first touch. */
function openCalendar(input: HTMLInputElement, pointer?: string) {
  if (pointer === "touch" || input.disabled || input.readOnly) return;
  try {
    input.showPicker();
  } catch {
    // A browser without it keeps the button at the field's end.
  }
}

type Props = Omit<ComponentProps<"input">, "type" | "ref"> & {
  type: Kind;
  fieldSize?: "md" | "sm";
  /** The field it looks like: the outlined one, or `Input`. */
  as?: ElementType;
};

export function DateField({ type, as: Field = TextField, className, ...rest }: Props) {
  const [typing, setTyping] = useState(false);
  const { own, setOwn, input } = useOwnValue(String(rest.defaultValue ?? ""));
  const value = rest.value === undefined ? own : String(rest.value);
  const Icon = type === "time" ? Clock : CalendarDays;
  return (
    <span className={cn("relative grid", className)}>
      <Field
        {...rest}
        ref={input}
        type={type}
        className={cn("[grid-area:1/1] h-full", !typing && "cq-day")}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
          setOwn(event.target.value);
          rest.onChange?.(event);
        }}
        onClick={(event: React.MouseEvent<HTMLInputElement, PointerEvent>) =>
          openCalendar(event.currentTarget, event.nativeEvent.pointerType)
        }
        onKeyUp={() => setTyping(true)}
        onBlur={() => setTyping(false)}
      />
      {typing ? null : (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none [grid-area:1/1] flex min-w-0 items-center gap-2 px-3.5",
            rest.fieldSize === "sm" ? "text-xs" : "text-sm",
            value ? "text-codiq-text" : "text-codiq-text-muted",
            rest.disabled && "opacity-60"
          )}
        >
          <span className="flex-1 truncate">{inArabic(type, value)}</span>
          <Icon className="h-4 w-4 shrink-0" />
        </span>
      )}
    </span>
  );
}
