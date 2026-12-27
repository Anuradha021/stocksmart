import { SettingKey } from '../backend/constants/settings';
import type { SettingService } from '../backend/services/setting.service';
import { countDaysWithoutSale, isDeadStock, type StockActivity } from '../rules/deadStock.rules';
import type { ProductActivity, ProductActivityService } from './productActivity.service';

export interface DeadStockItem {
  activity: ProductActivity;
  daysWithoutSale: number;
}

// Finds products that sit on the shelf without selling.
export class DeadStockService {
  constructor(
    private readonly productActivityService: ProductActivityService,
    private readonly settingService: SettingService,
  ) {}

  async listDeadStock(): Promise<DeadStockItem[]> {
    const deadStockDays = await this.settingService.getNumber(SettingKey.DEAD_STOCK_DAYS);
    const { today, activities } = await this.productActivityService.loadActivities(deadStockDays);

    return activities.flatMap((activity) => {
      const stockActivity = toStockActivity(activity);
      if (!stockActivity || !isDeadStock(stockActivity, today, deadStockDays)) return [];
      return [{ activity, daysWithoutSale: countDaysWithoutSale(stockActivity, today) }];
    });
  }
}

// A product with nothing in stock has no stocked-since day and can never be dead stock.
function toStockActivity({
  quantityInStock,
  lastSaleDay,
  stockedSinceDay,
}: ProductActivity): StockActivity | null {
  return stockedSinceDay && { quantityInStock, lastSaleDay, stockedSinceDay };
}
