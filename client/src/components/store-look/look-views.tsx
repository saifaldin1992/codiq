/**
 * ق-509 — the five places a customer meets the store's look, drawn as each of them draws it. The
 * invoice is the real one, on an order made up for the preview.
 */
import { ShoppingBag, ShoppingCart } from "lucide-react";
import type { PrintOrder } from "@/components/order-print/documents";
import { Invoice } from "@/components/order-print/invoice";
import { Card } from "@/components/ui/card";
import { arStoreLook as words } from "@/i18n/ar-store-look";
import type { InvoiceChoice } from "@/lib/invoice-settings";
import { iqd } from "@/lib/locale";
import { AppIcon } from "./LookPictures";
import { LogoTile } from "./LogoTile";
import type { Look } from "./look-draft";

type ViewProps = { look: Look };
const PRICES = [25000, 40000];
const goLook =
  "block rounded-xl bg-codiq-accent py-2.5 text-center text-sm font-bold text-codiq-on-fill";

export function StoreView({ look }: ViewProps) {
  return (
    <div>
      <div className="flex items-center gap-2 bg-codiq-surface px-3 py-2.5">
        {look.logo ? (
          <img src={look.logo} alt="" loading="eager" className="h-8 w-8 rounded-lg object-cover" />
        ) : null}
        <span className="flex-1 truncate text-sm font-bold text-codiq-accent-strong">
          {look.name}
        </span>
        <ShoppingCart className="h-4 w-4 text-codiq-accent" />
      </div>
      <div className="space-y-3 p-3">
        {look.cover ? (
          <img
            src={look.cover}
            alt=""
            loading="eager"
            className="aspect-[3/1] w-full rounded-2xl object-cover"
          />
        ) : null}
        <p className="text-center text-lg font-bold leading-7">{look.headline ?? look.name}</p>
        <div className="grid grid-cols-2 gap-2">
          {[words["sample.product"], words["sample.second"]].map((name, index) => (
            <Card key={name} look="sm soft" className="text-xs">
              <span className="mb-2 grid h-16 place-items-center rounded-xl bg-codiq-accent-soft">
                <ShoppingBag className="h-7 w-7 text-codiq-accent-tint" />
              </span>
              <span className="block font-bold">{name}</span>
              <span className="block text-codiq-text-secondary">{iqd(PRICES[index])}</span>
            </Card>
          ))}
        </div>
        <span className={goLook}>{words["sample.order"]}</span>
      </div>
    </div>
  );
}

const PLAIN: InvoiceChoice = {
  ...{ headerNote: "", footerNote: "", supportPhone: "" },
  ...{ showIssueDate: false, showSku: false, showImages: false, showNote: false, showQr: false },
};
const ORDER: PrintOrder = {
  ...{ id: "preview", orderNumber: "1024", status: "new", createdAt: new Date().toISOString() },
  ...{ customerName: words["sample.customer"], recipientPhone: "07701234567" },
  ...{ shippingGovernorate: "Baghdad", shippingLandmark: words["sample.address"] },
  ...{ shippingAddressLine1: null, shippingAddressLine2: null },
  ...{ couponCode: null, customerNote: null, paymentStatus: "unpaid" },
  ...{ subtotalIqd: 50000, deliveryFeeIqd: 5000, totalIqd: 55000, codIqd: 55000 },
  ...{ discountIqd: 0, loyaltyPointsSpent: 0, loyaltyDiscountIqd: 0 },
  items: [
    {
      ...{ id: "1", productName: words["sample.product"], variantName: null, sku: null },
      ...{ quantity: 2, unitPriceIqd: 25000, lineTotalIqd: 50000 },
    },
  ],
};

export function InvoiceView({ look }: ViewProps) {
  const store = {
    ...{ slug: "", name: look.name, businessName: "", contactPhone: null, logoUrl: look.logo },
    theme: { accent: look.accent ?? undefined, font: look.font },
  };
  return (
    <div className="p-3">
      <Invoice sheet={{ store, invoice: PLAIN }} order={ORDER} />
    </div>
  );
}

export function MailView({ look }: ViewProps) {
  return (
    <div className="m-3 overflow-hidden rounded-2xl bg-codiq-surface">
      <p className="flex items-center gap-3 bg-codiq-accent p-4 font-bold text-codiq-on-fill">
        {look.logo ? <LogoTile look={look} className="h-12 w-12 rounded-xl" /> : null}
        {look.name}
      </p>
      <div className="space-y-3 p-4 text-sm leading-7">
        <p className="font-bold">{words["mail.title"]}</p>
        <p>{words["mail.text"]}</p>
        <span className={goLook}>{words["mail.button"]}</span>
      </div>
    </div>
  );
}

export function LinkView({ look }: ViewProps) {
  return (
    <div className="p-4">
      <div className="overflow-hidden rounded-2xl bg-codiq-surface text-sm">
        {look.logo ? (
          <LogoTile look={look} className="h-44 w-full [&>span]:h-32 [&>span]:w-32" />
        ) : null}
        <div className="space-y-1 p-3">
          <p className="font-bold">{look.name}</p>
          <p className="text-codiq-text-secondary">
            {words["link.text"].replace("{name}", look.name)}
          </p>
        </div>
      </div>
      {look.logo ? null : (
        <p className="mt-2 text-xs text-codiq-text-secondary">{words["link.noPicture"]}</p>
      )}
    </div>
  );
}

export function PhoneView({ look }: ViewProps) {
  const others = [words["phone.photos"], words["phone.maps"], words["phone.camera"]];
  return (
    <ul className="grid grid-cols-4 gap-3 px-4 py-10 text-center text-xs">
      {others.map((name) => (
        <li key={name} className="space-y-1.5">
          <span className="mx-auto block h-14 w-14 rounded-2xl bg-codiq-border" />
          {name}
        </li>
      ))}
      <li className="space-y-1.5" data-testid="look-phone-icon">
        <AppIcon look={look} className="mx-auto h-14 w-14 rounded-2xl text-2xl" />
        <span className="block truncate">{look.name}</span>
      </li>
    </ul>
  );
}
