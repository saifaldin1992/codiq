import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/**
 * HeroUI skin (owner directive 2026-09-02, «استخدمها كلها»): the platform's
 * button grammar follows the HeroUI reference — FULL-PILL radius, semibold
 * label, a soft accent-tinted focus ring, a press scale on the pointer, and
 * tinted SOFT variants for every semantic colour — executed entirely in
 * CODIQ tokens with zero new dependencies (ق-137 stands). Call sites that
 * pass their own padding keep winning through tailwind-merge.
 *
 * ق-385: the corners are one value, `--codiq-button-radius` (index.css), for every button; none
 * takes its own (ui:guard), so changing the shape everywhere is changing that value.
 */
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-button text-sm font-semibold transition-all duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 disabled:active:scale-100 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-4 focus-visible:ring-codiq-accent-soft focus-visible:border-ring aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:bg-primary-pressed shadow-[0_6px_16px_color-mix(in_srgb,var(--codiq-accent-fill,var(--codiq-accent))_28%,transparent)]",
        destructive:
          "bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 dark:bg-destructive/60",
        // HeroUI's soft-danger: the tinted refusal that doesn't shout.
        "destructive-soft":
          "bg-codiq-danger-soft text-codiq-danger hover:bg-codiq-danger-soft/80 focus-visible:ring-destructive/20",
        outline:
          "border border-codiq-border-strong bg-transparent hover:bg-codiq-neutral-soft dark:bg-transparent dark:border-input dark:hover:bg-input/50",
        "outline-accent":
          "border border-codiq-accent bg-transparent text-codiq-accent hover:bg-codiq-accent-soft",
        secondary: "bg-codiq-accent-soft text-codiq-accent-on-soft hover:bg-codiq-accent-soft/80",
        // HeroUI's tertiary: the quiet neutral fill.
        tertiary: "bg-codiq-neutral-soft text-codiq-text hover:bg-codiq-neutral-soft/80",
        ghost: "text-codiq-text-secondary hover:bg-codiq-neutral-soft dark:hover:bg-accent/50",
        // ق-382: a word in a line that does something; it takes no box of its own.
        text: "text-primary underline-offset-4 hover:underline active:scale-100",
        link: "text-primary underline-offset-4 hover:underline active:scale-100",
      },
      size: {
        default: "h-10 px-6 py-2 has-[>svg]:px-5",
        // ق-382: a small button inside a card or a row.
        xs: "h-8 gap-1 px-3 text-xs",
        sm: "h-9 gap-1.5 px-4 has-[>svg]:px-3.5",
        // ق-382: its label wraps and gives way, rather than push the button out of its card.
        lg: "h-12 min-w-0 shrink whitespace-normal px-8 text-base leading-tight has-[>svg]:px-6",
        icon: "size-10",
        "icon-xs": "size-8",
        "icon-sm": "size-9",
        "icon-lg": "size-12",
      },
    },
    compoundVariants: [
      {
        variant: "text",
        className:
          "h-auto gap-1 whitespace-normal rounded-md p-0 text-xs font-bold has-[>svg]:px-0",
      },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

/** The look alone, for a link that must stay a link: `className={buttonLook({ size: "sm" })}`. */
const buttonLook = (look?: Parameters<typeof buttonVariants>[0]) => cn(buttonVariants(look));

export { Button, buttonLook };
