import type { SaleEntity } from '../backend/repositories/sale.repository';
import { Decimal } from '../backend/utils/decimal';

type SaleItemEntity = SaleEntity['items'][number];

// Remembers how much of each bill line, and of each batch of that line, is already returned,
// including what an earlier return took and what the current return has planned so far.
export class ReturnedQuantities {
  private readonly quantityByKey = new Map<string, Decimal>();

  constructor(items: SaleItemEntity[]) {
    for (const item of items) {
      for (const returnItem of item.returnItems) this.add(item.id, returnItem.batchId, returnItem.quantity);
    }
  }

  add(saleItemId: string, batchId: string, quantity: Decimal): void {
    const key = toKey(saleItemId, batchId);
    this.quantityByKey.set(key, this.fromBatch(saleItemId, batchId).plus(quantity));
  }

  fromBatch(saleItemId: string, batchId: string): Decimal {
    return this.quantityByKey.get(toKey(saleItemId, batchId)) ?? new Decimal(0);
  }

  fromItem(item: SaleItemEntity): Decimal {
    return item.allocations.reduce(
      (total, allocation) => total.plus(this.fromBatch(item.id, allocation.batchId)),
      new Decimal(0),
    );
  }
}

function toKey(saleItemId: string, batchId: string): string {
  return `${saleItemId}/${batchId}`;
}
