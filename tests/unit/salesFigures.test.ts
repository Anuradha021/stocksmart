import { ProductUnit } from '@prisma/client';
import type { SoldItemSummary } from '../../src/backend/repositories/salesStatistics.repository';
import { Decimal } from '../../src/backend/utils/decimal';
import { calculateGst, sumByProduct, toMarginPercent, toProfitRow } from '../../src/reports/salesFigures';

function buildSoldItem(changes: Partial<SoldItemSummary> = {}): SoldItemSummary {
  return {
    productId: 'milk',
    productName: 'Milk 1L',
    unit: ProductUnit.PACKET,
    taxRate: new Decimal(5),
    quantity: new Decimal(8),
    paidAmount: new Decimal(432),
    costAmount: new Decimal(335),
    ...changes,
  };
}

describe('sales figures', () => {
  it("splits the doc's example of Rs 105 at 5% into Rs 100 taxable and Rs 2.50 each of CGST and SGST", () => {
    expect(calculateGst(new Decimal(105), 5)).toEqual({
      salesAmount: 105,
      taxableValue: 100,
      cgst: 2.5,
      sgst: 2.5,
      totalTax: 5,
    });
  });

  it('counts revenue without GST, because the GST belongs to the government', () => {
    const [milk] = sumByProduct([buildSoldItem()]);

    expect(milk?.revenue.toDecimalPlaces(2).toNumber()).toBe(411.43);
  });

  it('joins the rows of one product sold at two tax rates', () => {
    const rows = [buildSoldItem(), buildSoldItem({ taxRate: new Decimal(12), quantity: new Decimal(2) })];

    const products = sumByProduct(rows);

    expect(products).toHaveLength(1);
    expect(products[0]?.quantity.toNumber()).toBe(10);
  });

  it('works out profit and margin from revenue and cost', () => {
    const revenue = new Decimal(200);
    const cost = new Decimal(150);

    expect(toProfitRow(revenue, cost)).toEqual({ revenue: 200, cost: 150, profit: 50 });
    expect(toMarginPercent(revenue, cost)).toBe(25);
  });

  it('gives a margin of 0 when nothing was sold', () => {
    expect(toMarginPercent(new Decimal(0), new Decimal(0))).toBe(0);
  });
});
