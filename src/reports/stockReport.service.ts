import type { DeadStockDto, ReorderSuggestionDto } from '../backend/dto/report.dto';
import { formatCalendarDay } from '../backend/utils/calendarDay';
import type { DeadStockService } from '../inventory/deadStock.service';
import type { ReorderService } from '../inventory/reorder.service';

const AVERAGE_DECIMAL_PLACES = 2;

// Reports about what is on the shelf: what to reorder and what is not selling.
export class StockReportService {
  constructor(
    private readonly reorderService: ReorderService,
    private readonly deadStockService: DeadStockService,
  ) {}

  async getReorderReport(): Promise<ReorderSuggestionDto[]> {
    const suggestions = await this.reorderService.listSuggestions();
    return suggestions.map(
      ({ activity: { product }, currentStock, averageDailySales, reorderPoint, orderQuantity }) => ({
        productId: product.id,
        productName: product.name,
        unit: product.unit,
        currentStock: currentStock.toNumber(),
        averageDailySales: averageDailySales.toDecimalPlaces(AVERAGE_DECIMAL_PLACES).toNumber(),
        reorderPoint: reorderPoint.toDecimalPlaces(AVERAGE_DECIMAL_PLACES).toNumber(),
        orderQuantity: orderQuantity.toNumber(),
      }),
    );
  }

  async getDeadStockReport(): Promise<DeadStockDto[]> {
    const deadStock = await this.deadStockService.listDeadStock();
    return deadStock.map(({ activity: { product, quantityInStock, lastSaleDay }, daysWithoutSale }) => ({
      productId: product.id,
      productName: product.name,
      unit: product.unit,
      quantityInStock: quantityInStock.toNumber(),
      lastSaleDate: lastSaleDay && formatCalendarDay(lastSaleDay),
      daysWithoutSale,
    }));
  }
}
