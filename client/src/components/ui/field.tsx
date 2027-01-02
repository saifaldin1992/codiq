/**
 * ق-381 — the outlined field: a line of text, a choice from a list, a longer text. It was written
 * by hand in some 350 places, each with its own height, border and focus look; here they are one.
 *
 * `fieldSize="sm"` is for a field inside a row. It fills its place unless `className`
 * gives it a width. The filled
 * field of the sign-in and settings forms is `<Input>`; a password is `<PasswordInput>`.
 */
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { Box } from "./box";

const LOOK = [
  "w-full border border-codiq-field-line bg-codiq-surface text-codiq-text outline-none transition",
  "focus:border-codiq-accent focus:ring-4 focus:ring-codiq-accent/10",
  "disabled:cursor-not-allowed disabled:opacity-60",
].join(" ");
const SIZES = {
  md: "rounded-xl px-3 py-2.5 text-sm",
  sm: "rounded-lg px-2.5 py-2 text-xs",
};

type Size = { fieldSize?: keyof typeof SIZES };
/** The look alone, for a password field that must match the fields around it. */
export const fieldLook = (size: keyof typeof SIZES = "md", className?: string) =>
  cn(LOOK, SIZES[size], className);

/** The box around a bare search field, so it answers when someone is writing in it (ق-491). */
export const boxLook = "focus-within:ring-2 focus-within:ring-codiq-accent";

export function TextField({ fieldSize, className, ...rest }: ComponentProps<"input"> & Size) {
  return <Box className={fieldLook(fieldSize, className)} {...rest} />;
}

export function SelectField({ fieldSize, className, ...rest }: ComponentProps<"select"> & Size) {
  return <select className={fieldLook(fieldSize, className)} {...rest} />;
}

export function TextAreaField({
  fieldSize,
  className,
  ...rest
}: ComponentProps<"textarea"> & Size) {
  return <textarea className={fieldLook(fieldSize, className)} {...rest} />;
}
