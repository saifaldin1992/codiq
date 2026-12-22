/** ق-386 — which product a stock record is about: its name, the variant, the code. */
export function StockRecordName(props: { name: string; variant: string | null; sku: string }) {
  return (
    <p className="text-sm font-bold text-codiq-text">
      {props.name}
      {props.variant ? <span className="text-codiq-text-muted"> · {props.variant}</span> : null}
      <span className="mr-2 font-mono text-[11px] text-codiq-text-muted" dir="ltr">
        {props.sku}
      </span>
    </p>
  );
}
