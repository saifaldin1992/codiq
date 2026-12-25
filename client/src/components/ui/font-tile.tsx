/** One font to choose, written in itself: its name over a line of words (ق-508, ق-509). */
import type { ButtonHTMLAttributes } from "react";

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "className" | "type"> & {
  on: boolean;
  family: string | undefined;
  name: string;
  sample: string;
};

export function FontTile({ on, family, name, sample, ...rest }: Props) {
  return (
    <button
      {...rest}
      type="button"
      aria-pressed={on}
      style={{ fontFamily: family }}
      className={
        "rounded-2xl border border-codiq-field-line p-3 text-start text-codiq-text " +
        "aria-pressed:border-codiq-accent aria-pressed:bg-codiq-accent-soft"
      }
    >
      <span className="block font-bold">{name}</span>
      <span className="block text-xs">{sample}</span>
    </button>
  );
}
