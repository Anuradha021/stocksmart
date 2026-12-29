import { Prisma, ReturnOutcome, type ProductUnit } from '@prisma/client';
import type { DatabaseClient } from '../config/database';
import type { Decimal } from '../utils/decimal';

export interface ProductSalesHistory {
  productId: string;
  unitsSoldSince: Decimal;
  firstSaleDate: Date;
  lastSaleDate: Date;
}

export interface SoldItemFilters {
  startsAt: Date;
  endsBefore: Date;
  productId?: string;
  soldById?: string;
}

// One row per product and tax rate, netting what was sold in the period against what was
// returned in the period. A return counts in the period it happened (its returnDate), not the
// period of the original sale, so a finished month's figures never change after a later return.
export interface SoldItemSummary {
  productId: string;
  productName: string;
  unit: ProductUnit;
  taxRate: Decimal;
  quantity: Decimal;
  // What the customer paid, GST included, after the bill discount, less refunds in the period.
  paidAmount: Decimal;
  // Cost of the batches sold, less the cost of units restocked in the period.
  costAmount: Decimal;
}

// Read-only totals over sales. Cancelled bills never count.
export interface ISalesStatisticsRepository {
  findProductSalesHistory(soldSince: Date): Promise<ProductSalesHistory[]>;
  summarizeSoldItems(filters: SoldItemFilters): Promise<SoldItemSummary[]>;
  countBills(filters: SoldItemFilters): Promise<number>;
}

// Units a customer brought back are not really sold, so sales velocity uses the quantity kept.
const RETURNED_QUANTITIES = Prisma.sql`
  SELECT "saleItemId", SUM("quantity") AS "quantity" FROM "SaleReturnItem" GROUP BY "saleItemId"`;

const RESTOCKED_COSTS = Prisma.sql`
  SELECT returnItem."id" AS "returnItemId", SUM(returnItem."quantity" * soldBatch."costPrice") AS "amount"
  FROM "SaleReturnItem" returnItem
  JOIN "SaleItemBatch" soldBatch
    ON soldBatch."saleItemId" = returnItem."saleItemId" AND soldBatch."batchId" = returnItem."batchId"
  WHERE returnItem."outcome" = ${ReturnOutcome.RESTOCKED}::"ReturnOutcome"
  GROUP BY returnItem."id"`;

export class PrismaSalesStatisticsRepository implements ISalesStatisticsRepository {
  constructor(private readonly prisma: DatabaseClient) {}

  findProductSalesHistory(soldSince: Date): Promise<ProductSalesHistory[]> {
    return this.prisma.$queryRaw<ProductSalesHistory[]>`
      WITH returned AS (${RETURNED_QUANTITIES})
      SELECT si."productId" AS "productId",
        COALESCE(SUM(si."quantity" - COALESCE(r."quantity", 0)) FILTER (WHERE s."saleDate" >= ${soldSince}), 0)
          AS "unitsSoldSince",
        MIN(s."saleDate") AS "firstSaleDate",
        MAX(s."saleDate") AS "lastSaleDate"
      FROM "SaleItem" si
      JOIN "Sale" s ON s."id" = si."saleId"
      LEFT JOIN returned r ON r."saleItemId" = si."id"
      WHERE s."status" <> 'CANCELLED'
      GROUP BY si."productId"`;
  }

  summarizeSoldItems(filters: SoldItemFilters): Promise<SoldItemSummary[]> {
    return this.prisma.$queryRaw<SoldItemSummary[]>`
      WITH restocked_costs AS (${RESTOCKED_COSTS}),
      batch_costs AS (
        SELECT "saleItemId", SUM("quantity" * "costPrice") AS "amount" FROM "SaleItemBatch" GROUP BY "saleItemId"
      ),
      sold AS (
        SELECT si."productId", si."taxRate",
          si."quantity" AS "quantity",
          si."lineTotal" - si."discountAmount" AS "paid",
          COALESCE(c."amount", 0) AS "cost"
        FROM "SaleItem" si
        JOIN "Sale" s ON s."id" = si."saleId"
        LEFT JOIN batch_costs c ON c."saleItemId" = si."id"
        WHERE ${matchesSaleFilters(filters)} AND ${matchesProduct(filters)}
      ),
      returned AS (
        SELECT si."productId", si."taxRate",
          -returnItem."quantity" AS "quantity",
          -(si."lineTotal" - si."discountAmount") * returnItem."quantity" / si."quantity" AS "paid",
          -COALESCE(rc."amount", 0) AS "cost"
        FROM "SaleReturnItem" returnItem
        JOIN "SaleReturn" sr ON sr."id" = returnItem."saleReturnId"
        JOIN "SaleItem" si ON si."id" = returnItem."saleItemId"
        JOIN "Sale" s ON s."id" = si."saleId"
        LEFT JOIN restocked_costs rc ON rc."returnItemId" = returnItem."id"
        WHERE ${returnedInPeriod(filters)} AND ${matchesProduct(filters)}
      ),
      lines AS (SELECT * FROM sold UNION ALL SELECT * FROM returned)
      SELECT l."productId" AS "productId", p."name" AS "productName", p."unit" AS "unit",
        l."taxRate" AS "taxRate",
        SUM(l."quantity") AS "quantity",
        SUM(l."paid") AS "paidAmount",
        SUM(l."cost") AS "costAmount"
      FROM lines l
      JOIN "Product" p ON p."id" = l."productId"
      GROUP BY l."productId", p."name", p."unit", l."taxRate"
      ORDER BY p."name", l."taxRate"`;
  }

  async countBills(filters: SoldItemFilters): Promise<number> {
    const [{ count }] = await this.prisma.$queryRaw<[{ count: number }]>`
      SELECT COUNT(*)::int AS "count" FROM "Sale" s
      WHERE ${matchesSaleFilters(filters)}
        AND (${filters.productId ?? null}::uuid IS NULL OR EXISTS (
          SELECT 1 FROM "SaleItem" si WHERE si."saleId" = s."id" AND si."productId" = ${filters.productId ?? null}::uuid
        ))`;
    return count;
  }
}

function fromCountableSale({ soldById }: SoldItemFilters): Prisma.Sql {
  return Prisma.sql`s."status" <> 'CANCELLED'
    AND (${soldById ?? null}::uuid IS NULL OR s."soldById" = ${soldById ?? null}::uuid)`;
}

// A sale counts in the period it was made.
function matchesSaleFilters(filters: SoldItemFilters): Prisma.Sql {
  return Prisma.sql`${fromCountableSale(filters)}
    AND s."saleDate" >= ${filters.startsAt} AND s."saleDate" < ${filters.endsBefore}`;
}

// A return counts in the period it was made, which may be later than the sale's period.
function returnedInPeriod(filters: SoldItemFilters): Prisma.Sql {
  return Prisma.sql`${fromCountableSale(filters)}
    AND sr."returnDate" >= ${filters.startsAt} AND sr."returnDate" < ${filters.endsBefore}`;
}

function matchesProduct({ productId }: SoldItemFilters): Prisma.Sql {
  return Prisma.sql`(${productId ?? null}::uuid IS NULL OR si."productId" = ${productId ?? null}::uuid)`;
}
