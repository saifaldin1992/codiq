/** ق-379 — a link that looks like the market's main button: «تصفّح الماركت», «إلى السلة». */
import type { ReactNode } from "react";
import { Link } from "wouter";
import { buttonLook } from "@/components/ui/button";

export function MarketButtonLink(props: { href: string; children: ReactNode; testId?: string }) {
  return (
    <Link href={props.href} className={buttonLook()} data-testid={props.testId}>
      {props.children}
    </Link>
  );
}
