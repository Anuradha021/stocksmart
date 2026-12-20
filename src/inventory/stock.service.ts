import type { ProductStockResponseDto, StockBatchResponseDto } from '../backend/dto/stock.dto';
import type { IProductRepository } from '../backend/repositories/product.repository';
import type {
  IStockBatchRepository,
  ProductWithStock,
  StockBatchEntity,
} from '../backend/repositories/stockBatch.repository';
import { formatCalendarDay } from '../backend/utils/calendarDay';
import { sumDecimals } from '../backend/utils/decimal';
import { determineBatchStatus } from '../rules/batchStatus.rules';
import { isExpired, type ExpiryWindow } from '../rules/expiry.rules';
import type { ExpiryWindowService } from './expiryWindow.service';

// Answers questions about stock; it never changes any.
export class StockService {
  constructor(
    private readonly stockBatchRepository: IStockBatchRepository,
    private readonly productRepository: IProductRepository,
    private readonly expiryWindowService: ExpiryWindowService,
  ) {}

  async listCurrentStock(): Promise<ProductStockResponseDto[]> {
    const { today } = await this.expiryWindowService.getCurrentWindow();
    const products = await this.stockBatchRepository.findProductsWithStock();
    return products.map((product) => toProductStock(product, today));
  }

  async listBatches(productId: string): Promise<StockBatchResponseDto[]> {
    const product = await this.productRepository.getById(productId);
    const batches = await this.stockBatchRepository.findByProduct(product.id);
    const expiryWindow = await this.expiryWindowService.getCurrentWindow();
    return batches.map((batch) => toBatchResponse(batch, expiryWindow));
  }
}

function toProductStock(product: ProductWithStock, today: Date): ProductStockResponseDto {
  const expiredBatches = product.batches.filter((batch) => isExpired({ ...batch, product }, today));
  const totalQuantity = sumDecimals(product.batches.map((batch) => batch.quantityRemaining));
  const expiredQuantity = sumDecimals(expiredBatches.map((batch) => batch.quantityRemaining));
  return {
    productId: product.id,
    productCode: product.productCode,
    productName: product.name,
    category: product.category.name,
    unit: product.unit,
    status: product.status,
    lowStockLimit: product.lowStockLimit.toNumber(),
    totalQuantity: totalQuantity.toNumber(),
    sellableQuantity: totalQuantity.minus(expiredQuantity).toNumber(),
    expiredQuantity: expiredQuantity.toNumber(),
  };
}

// The status is worked out now, because the stored one can be up to a day old.
function toBatchResponse(batch: StockBatchEntity, expiryWindow: ExpiryWindow): StockBatchResponseDto {
  return {
    id: batch.id,
    batchNumber: batch.batchNumber,
    quantityReceived: batch.quantityReceived.toNumber(),
    quantityRemaining: batch.quantityRemaining.toNumber(),
    costPrice: batch.costPrice.toNumber(),
    expiryDate: batch.expiryDate && formatCalendarDay(batch.expiryDate),
    receivedDate: batch.receivedDate.toISOString(),
    status: determineBatchStatus(batch, expiryWindow),
  };
}
