import type { ProductUnit } from '@prisma/client';
import type { GstRowDto, ProfitRowDto } from '../backend/dto/report.dto';
import type { SoldItemSummary } from '../backend/repositories/salesStatistics.repository';
import { Decimal, sumDecimals } from '../backend/utils/decimal';
import { roundMoney } from '../backend/utils/money';
import { calculateIncludedTax, removeTax, roundTaxForEqualSplit } from '../billing/gst';

const ONE_HUNDRED_PERCENT = 100;

export interface ProductTotals {
  productId: string;
  productName: string;
  unit: ProductUnit;
  quantity: Decimal;
  paidAmount: Decimal;
  // What the shop keeps: the paid amount without GST, which belongs to the government.
  revenue: Decimal;
  costAmount: Decimal;
}

// A product sold at two tax rates (the rate changed in the period) comes in two rows; join them.
export function sumByProduct(soldItems: SoldItemSummary[]): ProductTotals[] {
  const totalsByProduct = new Map<string, ProductTotals>();
  for (const item of soldItems) {
    const totals = totalsByProduct.get(item.productId) ?? emptyTotals(item);
    totals.quantity = totals.quantity.plus(item.quantity);
    totals.paidAmount = totals.paidAmount.plus(item.paidAmount);
    totals.revenue = totals.revenue.plus(removeTax(new Decimal(item.paidAmount), new Decimal(item.taxRate)));
    totals.costAmount = totals.costAmount.plus(item.costAmount);
    totalsByProduct.set(item.productId, totals);
  }
  return [...totalsByProduct.values()];
}

export function calculateGst(paidAmount: Decimal, taxRate: number): GstRowDto {
  const totalTax = roundTaxForEqualSplit([calculateIncludedTax(paidAmount, new Decimal(taxRate))]);
  const half = totalTax.dividedBy(2).toNumber();
  return {
    salesAmount: roundMoney(paidAmount).toNumber(),
    taxableValue: roundMoney(paidAmount).minus(totalTax).toNumber(),
    cgst: half,
    sgst: half,
    totalTax: totalTax.toNumber(),
  };
}

export function sumGstRows(rows: GstRowDto[]): GstRowDto {
  const sum = (pick: (row: GstRowDto) => number) =>
    roundMoney(sumDecimals(rows.map((row) => new Decimal(pick(row))))).toNumber();
  return {
    salesAmount: sum((row) => row.salesAmount),
    taxableValue: sum((row) => row.taxableValue),
    cgst: sum((row) => row.cgst),
    sgst: sum((row) => row.sgst),
    totalTax: sum((row) => row.totalTax),
  };
}

export function toProfitRow(revenue: Decimal, cost: Decimal): ProfitRowDto {
  const roundedRevenue = roundMoney(revenue);
  const roundedCost = roundMoney(cost);
  return {
    revenue: roundedRevenue.toNumber(),
    cost: roundedCost.toNumber(),
    profit: roundedRevenue.minus(roundedCost).toNumber(),
  };
}

export function toMarginPercent(revenue: Decimal, cost: Decimal): number {
  if (revenue.isZero()) return 0;
  return roundMoney(revenue.minus(cost).dividedBy(revenue).times(ONE_HUNDRED_PERCENT)).toNumber();
}

function emptyTotals({ productId, productName, unit }: SoldItemSummary): ProductTotals {
  const zero = new Decimal(0);
  return { productId, productName, unit, quantity: zero, paidAmount: zero, revenue: zero, costAmount: zero };
}
