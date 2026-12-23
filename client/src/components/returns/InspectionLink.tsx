/** ق-479 — from a return to «فحص المرتجعات», where its pieces wait for the merchant's word. */
import { PackageCheck } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";

export function InspectionLink({ storeSlug, label }: { storeSlug: string; label: string }) {
  const stock = `/merchant/stores/${encodeURIComponent(storeSlug)}/dashboard/products/inventory`;
  return (
    <Button asChild size="sm" variant="outline">
      <Link href={stock} data-testid="open-return-inspection">
        <PackageCheck className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </Link>
    </Button>
  );
}
