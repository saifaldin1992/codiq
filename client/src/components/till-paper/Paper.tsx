/** ق-521 — the till's paper: the store on top, what happened, and the number at the foot. */
import type { ReactNode } from "react";
import { displayPhone } from "@/lib/contact-links";
import { Barcode } from "./Barcode";

export type ReceiptSettings = { paper: "80" | "58"; logo: boolean; auto: boolean; foot: string };
export type PaperShop = {
  name: string;
  address: string | null;
  phone: string | null;
  /** The picture itself, so it prints without a connection. */
  logo: string | null;
};
export type PaperLook = { shop: PaperShop; receipt: ReceiptSettings };

export const Rule = () => <hr className="my-1.5 border-0 border-t border-dashed border-current" />;

export function Row(props: { label: ReactNode; value: ReactNode; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-2 ${props.strong ? "text-[1.25em] font-bold" : ""}`}>
      <span>{props.label}</span>
      <span className="shrink-0 tabular-nums">{props.value}</span>
    </div>
  );
}

/** «POS-K7M2-1042» is scanned as «K7M2-1042»: a shorter code is a wider, surer one. */
const shortNumber = (number: string) => number.replace(/^POS-/, "");

type Props = { look: PaperLook; title?: string; number?: string; children: ReactNode };

export function Paper({ look: { shop, receipt }, title, number, children }: Props) {
  return (
    <div className="cq-paper" data-paper={receipt.paper}>
      <div className="text-center">
        {receipt.logo && shop.logo && (
          <img
            loading="eager"
            src={shop.logo}
            alt=""
            className="mx-auto mb-1 max-h-[16mm] max-w-[36mm]"
          />
        )}
        <p className="text-[1.3em] font-bold">{shop.name}</p>
        {shop.address && <p>{shop.address}</p>}
        {shop.phone && <p dir="ltr">{displayPhone(shop.phone)}</p>}
        {title && <p className="mt-1 text-[1.1em] font-bold">{title}</p>}
      </div>
      <Rule />
      {children}
      {number && (
        <div className="mt-2 text-center">
          <Barcode text={shortNumber(number)} />
          <p dir="ltr" className="font-bold">
            {number}
          </p>
        </div>
      )}
    </div>
  );
}
