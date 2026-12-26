import { sumDecimals, type Decimal } from '../backend/utils/decimal';
import { roundMoney } from '../backend/utils/money';

const ONE_HUNDRED_PERCENT = 100;

// Prices include GST, so the tax is taken out of the price: tax = price - price / (1 + rate).
export function calculateIncludedTax(paidAmount: Decimal, taxRatePercent: Decimal): Decimal {
  return paidAmount.minus(removeTax(paidAmount, taxRatePercent));
}

export function removeTax(paidAmount: Decimal, taxRatePercent: Decimal): Decimal {
  return paidAmount.dividedBy(taxRatePercent.dividedBy(ONE_HUNDRED_PERCENT).plus(1));
}

// One half is rounded and then doubled, so CGST and SGST are always exactly equal.
export function roundTaxForEqualSplit(exactTaxes: Decimal[]): Decimal {
  return roundMoney(sumDecimals(exactTaxes).dividedBy(2)).times(2);
}
