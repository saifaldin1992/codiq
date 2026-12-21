/** ق-379 — a link that looks like the market's main button: «تصفّح الماركت», «إلى السلة». */
import type { ReactNode } from "react";
import { Link } from "wouter";

const LOOK = "rounded-full bg-codiq-accent px-5 py-2.5 text-sm font-bold text-codiq-surface";

export function MarketButtonLink(props: { href: string; children: ReactNode; testId?: string }) {
  return (
    <Link href={props.href} className={LOOK} data-testid={props.testId}>
      {props.children}
    </Link>
  );
}
