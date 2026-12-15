import { formatCommissionMoney, share } from "../lib/commission";

export function CommissionCallout({
  sellingPrice,
  percent,
}: {
  sellingPrice: number;
  percent: number;
}) {
  const split = share(sellingPrice, percent);
  return (
    <p className="muted commission-callout" style={{ margin: "8px 0 0" }}>
      MittiLok admin {split.percent}% · {formatCommissionMoney(split.adminAmount)} · Your share{" "}
      {formatCommissionMoney(split.nurseryAmount)}
    </p>
  );
}
