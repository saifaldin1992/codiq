/**
 * ق-382 — a button that is one small picture, at the end of a row or a line. `label` is what a
 * screen reader hears. `<DeleteButton>` is the bin; its caller asks before anything goes.
 */
import { Trash2, type LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";

type Props = Omit<ComponentProps<"button">, "aria-label" | "children"> & { label: string };

export function IconButton({ icon: Icon, label, ...rest }: Props & { icon: LucideIcon }) {
  return (
    <Button type="button" variant="ghost" size="icon-xs" aria-label={label} {...rest}>
      <Icon />
    </Button>
  );
}

export function DeleteButton(props: Props) {
  return <IconButton icon={Trash2} className="text-codiq-danger" {...props} />;
}
