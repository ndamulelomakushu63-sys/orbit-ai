export function formatCurrency(amount: number, currencySymbol: string = 'R'): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(safeAmount));
  const prefix = safeAmount < 0 ? '-' : '';
  return `${prefix}${currencySymbol} ${formatted}`;
}
