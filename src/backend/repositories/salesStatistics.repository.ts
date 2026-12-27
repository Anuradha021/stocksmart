import { Prisma, type ProductUnit } from '@prisma/client';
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

// One row per product and tax rate. Returned units are already taken out.
export interface SoldItemSummary {
  productId: string;
  productName: string;
  unit: ProductUnit;
  taxRate: Decimal;
  quantity: Decimal;
  // What the customer paid, GST included, after the bill discount.
  paidAmount: Decimal;
  // Cost price of the batches the units were actually taken from.
  costAmount: Decimal;
}

// Read-only totals over sales. Cancelled bills never count.
export interface ISalesStatisticsRepository {
  findProductSalesHistory(soldSince: Date): Promise<ProductSalesHistory[]>;
  summarizeSoldItems(filters: SoldItemFilters): Promise<SoldItemSummary[]>;
  countBills(filters: SoldItemFilters): Promise<number>;
}

// Units a customer brought back are not really sold, so every total uses the quantity kept.
const RETURNED_QUANTITIES = Prisma.sql`
  SELECT "saleItemId", SUM("quantity") AS "quantity" FROM "SaleReturnItem" GROUP BY "saleItemId"`;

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
      WITH returned AS (${RETURNED_QUANTITIES}),
      batch_costs AS (
        SELECT "saleItemId", SUM("quantity" * "costPrice") AS "amount" FROM "SaleItemBatch" GROUP BY "saleItemId"
      ),
      lines AS (
        SELECT si."productId", si."taxRate", si."quantity" AS "sold",
          si."quantity" - COALESCE(r."quantity", 0) AS "kept",
          si."lineTotal" - si."discountAmount" AS "paid",
          COALESCE(c."amount", 0) AS "cost"
        FROM "SaleItem" si
        JOIN "Sale" s ON s."id" = si."saleId"
        LEFT JOIN returned r ON r."saleItemId" = si."id"
        LEFT JOIN batch_costs c ON c."saleItemId" = si."id"
        WHERE ${matchesSaleFilters(filters)} AND ${matchesProduct(filters)}
      )
      SELECT l."productId" AS "productId", p."name" AS "productName", p."unit" AS "unit",
        l."taxRate" AS "taxRate",
        SUM(l."kept") AS "quantity",
        SUM(l."paid" * l."kept" / l."sold") AS "paidAmount",
        SUM(l."cost" * l."kept" / l."sold") AS "costAmount"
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

function matchesSaleFilters({ startsAt, endsBefore, soldById }: SoldItemFilters): Prisma.Sql {
  return Prisma.sql`s."status" <> 'CANCELLED'
    AND s."saleDate" >= ${startsAt} AND s."saleDate" < ${endsBefore}
    AND (${soldById ?? null}::uuid IS NULL OR s."soldById" = ${soldById ?? null}::uuid)`;
}

function matchesProduct({ productId }: SoldItemFilters): Prisma.Sql {
  return Prisma.sql`(${productId ?? null}::uuid IS NULL OR si."productId" = ${productId ?? null}::uuid)`;
}
