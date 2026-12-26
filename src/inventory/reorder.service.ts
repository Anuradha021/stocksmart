import { ProductStatus } from '@prisma/client';
import { SettingKey } from '../backend/constants/settings';
import type { SettingService } from '../backend/services/setting.service';
import { countDaysBetween } from '../backend/utils/calendarDay';
import type { Decimal } from '../backend/utils/decimal';
import {
  calculateReorderPlan,
  hasEnoughSalesHistory,
  isReorderNeeded,
  type ReorderPlan,
} from '../rules/reorder.rules';
import type { ProductActivity, ProductActivityService } from './productActivity.service';

export interface ReorderSuggestion extends ReorderPlan {
  activity: ProductActivity;
  currentStock: Decimal;
}

// Works out which products to reorder and how much, from the last weeks of real sales.
export class ReorderService {
  constructor(
    private readonly productActivityService: ProductActivityService,
    private readonly settingService: SettingService,
  ) {}

  async listSuggestions(): Promise<ReorderSuggestion[]> {
    const salesHistoryDays = await this.settingService.getNumber(SettingKey.REORDER_SALES_HISTORY_DAYS);
    const daysToCover = await this.settingService.getNumber(SettingKey.REORDER_DAYS_TO_COVER);
    const { today, activities } = await this.productActivityService.loadActivities(salesHistoryDays);

    return activities
      .filter((activity) => activity.product.status === ProductStatus.ACTIVE)
      .filter(
        ({ firstSaleDay }) => firstSaleDay && hasEnoughSalesHistory(countDaysBetween(firstSaleDay, today)),
      )
      .map((activity) => toSuggestion(activity, { salesHistoryDays, daysToCover }))
      .filter((suggestion) => isReorderNeeded(suggestion, suggestion.currentStock));
  }
}

function toSuggestion(
  activity: ProductActivity,
  { salesHistoryDays, daysToCover }: { salesHistoryDays: number; daysToCover: number },
): ReorderSuggestion {
  const { product, sellableQuantity } = activity;
  const plan = calculateReorderPlan({
    currentStock: sellableQuantity,
    unitsSold: activity.recentUnitsSold,
    salesHistoryDays,
    leadDays: product.leadDays,
    safetyStock: product.safetyStock,
    daysToCover,
    unit: product.unit,
  });
  return { ...plan, activity, currentStock: sellableQuantity };
}
