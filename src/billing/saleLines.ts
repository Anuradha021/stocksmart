import type { CreateSaleDto } from '../backend/dto/sale.dto';
import type { ProductEntity } from '../backend/repositories/product.repository';
import type { TransactionRepositories } from '../backend/repositories/unitOfWork';
import { Decimal, sumDecimals } from '../backend/utils/decimal';
import { roundMoney } from '../backend/utils/money';
import { takeFromStock, type TakenStock } from '../inventory/takeFromStock';
import { isNearExpiry, type ExpiryWindow } from '../rules/expiry.rules';
import { ensureProductCanBeSold } from '../rules/sale.rules';
import type { BillLine } from './billCalculator';

export interface SaleLine extends BillLine {
  product: ProductEntity;
  quantity: Decimal;
  takenStock: TakenStock[];
}

type StockRepositories = Pick<TransactionRepositories, 'productRepository' | 'stockBatchRepository'>;

// Checks every requested item, takes it from stock and prices it at today's selling price.
export async function sellItems(
  { productRepository, stockBatchRepository }: StockRepositories,
  requestedItems: CreateSaleDto['items'],
  expiryWindow: ExpiryWindow,
): Promise<SaleLine[]> {
  const quantityByProductId = addUpQuantities(requestedItems);
  const lockedBatches = await stockBatchRepository.findInStockForUpdate([...quantityByProductId.keys()]);

  const lines: SaleLine[] = [];
  for (const [productId, quantity] of quantityByProductId) {
    const product = await productRepository.getById(productId);
    ensureProductCanBeSold(product, quantity);
    const takenStock = await takeFromStock(stockBatchRepository, {
      product,
      quantity,
      lockedBatches,
      expiryWindow,
    });
    lines.push(toSaleLine(product, takenStock, expiryWindow));
  }
  return lines;
}

// A product scanned twice becomes one bill line with the total quantity.
function addUpQuantities(requestedItems: CreateSaleDto['items']): Map<string, Decimal> {
  const quantityByProductId = new Map<string, Decimal>();
  for (const { productId, quantity } of requestedItems) {
    const quantitySoFar = quantityByProductId.get(productId) ?? new Decimal(0);
    quantityByProductId.set(productId, quantitySoFar.plus(quantity));
  }
  return quantityByProductId;
}

function toSaleLine(product: ProductEntity, takenStock: TakenStock[], expiryWindow: ExpiryWindow): SaleLine {
  const quantity = sumQuantities(takenStock);
  const nearExpiryStock = takenStock.filter(({ batch }) => isNearExpiry(batch, expiryWindow));
  const lineTotal = roundMoney(product.sellingPrice.times(quantity));
  return {
    product,
    quantity,
    takenStock,
    lineTotal,
    nearExpiryTotal: lineTotal.times(sumQuantities(nearExpiryStock)).dividedBy(quantity),
    taxRate: product.taxRate,
  };
}

function sumQuantities(takenStock: TakenStock[]): Decimal {
  return sumDecimals(takenStock.map(({ quantity }) => quantity));
}
