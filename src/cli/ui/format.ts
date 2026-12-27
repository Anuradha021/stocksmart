const MONEY_DECIMAL_PLACES = 2;

export function formatMoney(amount: number): string {
  return `Rs ${amount.toFixed(MONEY_DECIMAL_PLACES)}`;
}

export function formatDateTime(isoTimestamp: string): string {
  return new Date(isoTimestamp).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}
