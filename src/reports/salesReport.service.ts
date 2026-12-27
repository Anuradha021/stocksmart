import { ProductStatus } from '@prisma/client';
import type {
  GstSummaryDto,
  ProfitReportDto,
  ReportPeriodQueryDto,
  SalesReportDto,
  SalesReportQueryDto,
  TopProductsDto,
  TopProductsQueryDto,
} from '../backend/dto/report.dto';
import type { ISalesStatisticsRepository } from '../backend/repositories/salesStatistics.repository';
import type { IStockBatchRepository } from '../backend/repositories/stockBatch.repository';
import { toCalendarDay } from '../backend/utils/calendarDay';
import type { IClock } from '../backend/utils/clock';
import { sumDecimals } from '../backend/utils/decimal';
import { roundMoney } from '../backend/utils/money';
import { resolvePeriod, type ResolvedPeriod } from './reportPeriod';
import {
  calculateGst,
  sumByProduct,
  sumGstRows,
  toMarginPercent,
  toProfitRow,
  type ProductTotals,
} from './salesFigures';

// Reports built from what was sold in a period: sales, profit, GST and fast or slow movers.
export class SalesReportService {
  constructor(
    private readonly salesStatisticsRepository: ISalesStatisticsRepository,
    private readonly stockBatchRepository: IStockBatchRepository,
    private readonly clock: IClock,
  ) {}

  async getSalesReport({ productId, staffId, ...requested }: SalesReportQueryDto): Promise<SalesReportDto> {
    const { period, startsAt, endsBefore } = this.resolve(requested);
    const filters = { startsAt, endsBefore, productId, soldById: staffId };
    const products = sumByProduct(await this.salesStatisticsRepository.summarizeSoldItems(filters));
    return {
      ...period,
      billCount: await this.salesStatisticsRepository.countBills(filters),
      salesAmount: roundMoney(sumDecimals(products.map((product) => product.paidAmount))).toNumber(),
      products: products.map((product) => ({
        ...toProductRow(product),
        salesAmount: roundMoney(product.paidAmount).toNumber(),
      })),
    };
  }

  async getProfitReport(requested: ReportPeriodQueryDto): Promise<ProfitReportDto> {
    const { period, products } = await this.loadProducts(requested);
    const revenue = sumDecimals(products.map((product) => product.revenue));
    const cost = sumDecimals(products.map((product) => product.costAmount));
    return {
      ...period,
      ...toProfitRow(revenue, cost),
      marginPercent: toMarginPercent(revenue, cost),
      products: products.map((product) => ({
        ...toProductRow(product),
        ...toProfitRow(product.revenue, product.costAmount),
      })),
    };
  }

  async getGstSummary(requested: ReportPeriodQueryDto): Promise<GstSummaryDto> {
    const { period, startsAt, endsBefore } = this.resolve(requested);
    const soldItems = await this.salesStatisticsRepository.summarizeSoldItems({ startsAt, endsBefore });
    const taxRates = [...new Set(soldItems.map((item) => item.taxRate.toNumber()))].sort((a, b) => a - b);
    const rates = taxRates.map((taxRate) => {
      const paidAtRate = soldItems.filter((item) => item.taxRate.toNumber() === taxRate);
      return { taxRate, ...calculateGst(sumDecimals(paidAtRate.map((item) => item.paidAmount)), taxRate) };
    });
    return { ...period, rates, total: sumGstRows(rates) };
  }

  async getTopProducts({ limit, ...requested }: TopProductsQueryDto): Promise<TopProductsDto> {
    const { period, products } = await this.loadProducts(requested);
    const soldByProduct = new Map(
      products.map((product) => [product.productId, product.quantity.toNumber()]),
    );
    const activeProducts = (await this.stockBatchRepository.findProductsWithStock()).filter(
      (product) => product.status === ProductStatus.ACTIVE,
    );
    // Slow movers include products that sold nothing at all: those are the slowest.
    const allRows = activeProducts.map((product) => ({
      productId: product.id,
      productName: product.name,
      unit: product.unit,
      quantitySold: soldByProduct.get(product.id) ?? 0,
    }));
    const byQuantity = [...allRows].sort((first, second) => second.quantitySold - first.quantitySold);
    return {
      ...period,
      fastMoving: byQuantity.filter((row) => row.quantitySold > 0).slice(0, limit),
      slowMoving: byQuantity.reverse().slice(0, limit),
    };
  }

  private async loadProducts(requested: ReportPeriodQueryDto) {
    const { period, startsAt, endsBefore } = this.resolve(requested);
    const soldItems = await this.salesStatisticsRepository.summarizeSoldItems({ startsAt, endsBefore });
    return { period, products: sumByProduct(soldItems) };
  }

  private resolve(requested: ReportPeriodQueryDto): ResolvedPeriod {
    return resolvePeriod(requested, toCalendarDay(this.clock.now()));
  }
}

function toProductRow({ productId, productName, unit, quantity }: ProductTotals) {
  return { productId, productName, unit, quantitySold: quantity.toNumber() };
}
