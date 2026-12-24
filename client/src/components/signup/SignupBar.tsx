import type { ReactNode } from "react";
import { Link } from "wouter";
import { BrandLogo } from "@/components/BrandLogo";

/** The bar over the sign-up pages. */
export function SignupBar({ children }: { children?: ReactNode }) {
  return (
    <header className="flex items-center justify-between gap-3 border-b border-codiq-border bg-codiq-surface px-4 py-3">
      <Link href="/">
        <BrandLogo />
      </Link>
      {children}
    </header>
  );
}
