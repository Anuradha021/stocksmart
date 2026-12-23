import { Decimal } from './decimal';

const MONEY_DECIMAL_PLACES = 2;

export function roundMoney(amount: Decimal): Decimal {
  return amount.toDecimalPlaces(MONEY_DECIMAL_PLACES, Decimal.ROUND_HALF_UP);
}

// Rounding each amount on its own could lose or invent a paisa (three times 3.333 gives 9.99, not
// 10.00). Rounding the running total instead keeps the sum of the parts equal to the rounded sum.
export function roundKeepingSum(amounts: Decimal[]): Decimal[] {
  let runningTotal = new Decimal(0);
  return amounts.map((amount) => {
    const previousRoundedTotal = roundMoney(runningTotal);
    runningTotal = runningTotal.plus(amount);
    return roundMoney(runningTotal).minus(previousRoundedTotal);
  });
}
