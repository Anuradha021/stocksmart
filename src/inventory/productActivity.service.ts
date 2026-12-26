import type { ISalesStatisticsRepository } from '../backend/repositories/salesStatistics.repository';
import type { IStockBatchRepository, ProductWithStock } from '../backend/repositories/stockBatch.repository';
import { addDays, startOfShopDay, toCalendarDay } from '../backend/utils/calendarDay';
import { Decimal } from '../backend/utils/decimal';
import type { ExpiryWindowService } from './expiryWindow.service';
import { getQuantityInStock, getSellableQuantity, getStockedSinceDay } from './productStock';

// Stock and sales of one product side by side: what the reorder and dead-stock rules look at.
export interface ProductActivity {
  product: ProductWithStock;
  quantityInStock: Decimal;
  sellableQuantity: Decimal;
  stockedSinceDay: Date | null;
  recentUnitsSold: Decimal;
  // null when the product was never sold.
  firstSaleDay: Date | null;
  lastSaleDay: Date | null;
}

export interface ActivitySnapshot {
  today: Date;
  activities: ProductActivity[];
}

export class ProductActivityService {
  constructor(
    private readonly stockBatchRepository: IStockBatchRepository,
    private readonly salesStatisticsRepository: ISalesStatisticsRepository,
    private readonly expiryWindowService: ExpiryWindowService,
  ) {}

  /** recentDays: how many days back "recent units sold" counts. */
  async loadActivities(recentDays: number): Promise<ActivitySnapshot> {
    const { today } = await this.expiryWindowService.getCurrentWindow();
    const soldSince = startOfShopDay(addDays(today, -recentDays));
    const products = await this.stockBatchRepository.findProductsWithStock();
    const histories = await this.salesStatisticsRepository.findProductSalesHistory(soldSince);
    const historyByProduct = new Map(histories.map((history) => [history.productId, history]));

    const activities = products.map((product) => {
      const history = historyByProduct.get(product.id);
      return {
        product,
        quantityInStock: getQuantityInStock(product),
        sellableQuantity: getSellableQuantity(product, today),
        stockedSinceDay: getStockedSinceDay(product),
        recentUnitsSold: history ? new Decimal(history.unitsSoldSince) : new Decimal(0),
        firstSaleDay: history ? toCalendarDay(history.firstSaleDate) : null,
        lastSaleDay: history ? toCalendarDay(history.lastSaleDate) : null,
      };
    });
    return { today, activities };
  }
}
