export type CommissionShare = {
  percent: number;
  adminAmount: number;
  nurseryAmount: number;
};

export function share(sellingPrice: number, percent: number): CommissionShare {
  const price = Number.isFinite(sellingPrice) && sellingPrice > 0 ? sellingPrice : 0;
  const pct = Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0;
  const adminAmount = Math.round((price * pct) / 100 * 100) / 100;
  const nurseryAmount = Math.round((price - adminAmount) * 100) / 100;
  return { percent: pct, adminAmount, nurseryAmount };
}

export function formatCommissionMoney(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value || 0);
}
