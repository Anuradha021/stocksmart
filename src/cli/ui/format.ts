const MONEY_DECIMAL_PLACES = 2;

export function formatMoney(amount: number): string {
  return `Rs ${amount.toFixed(MONEY_DECIMAL_PLACES)}`;
}

export function formatDateTime(isoTimestamp: string): string {
  return new Date(isoTimestamp).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

// A date as YYYY-MM-DD on this computer's calendar, the form the server's date filters expect.
export function formatLocalDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}
