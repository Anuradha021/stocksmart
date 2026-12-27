import { randomUUID } from 'crypto';
import { BatchStatus, ProductStatus, ProductUnit } from '@prisma/client';
import type { StockBatchEntity } from '../../src/backend/repositories/stockBatch.repository';
import { parseCalendarDay } from '../../src/backend/utils/calendarDay';
import { Decimal } from '../../src/backend/utils/decimal';

const A_PAST_MOMENT = new Date('2026-12-01T10:00:00Z');

export const MILK_PRODUCT: StockBatchEntity['product'] = {
  id: randomUUID(),
  productCode: 'MILK-1L',
  name: 'Milk 1L',
  categoryId: randomUUID(),
  unit: ProductUnit.PACKET,
  sellingPrice: new Decimal(60),
  taxRate: new Decimal(5),
  tracksExpiry: true,
  lowStockLimit: new Decimal(10),
  leadDays: 2,
  safetyStock: new Decimal(15),
  status: ProductStatus.ACTIVE,
  createdAt: A_PAST_MOMENT,
  updatedAt: A_PAST_MOMENT,
};

interface BatchOptions {
  id?: string;
  quantity?: number;
  expiresOn?: string | null;
  receivedDate?: Date;
  product?: Partial<StockBatchEntity['product']>;
}

export function buildBatch(options: BatchOptions = {}): StockBatchEntity {
  const {
    id = randomUUID(),
    quantity = 20,
    expiresOn = '2026-12-28',
    receivedDate = A_PAST_MOMENT,
  } = options;
  const product = { ...MILK_PRODUCT, ...options.product };
  return {
    id,
    productId: product.id,
    purchaseItemId: randomUUID(),
    batchNumber: 'B-1021',
    quantityReceived: new Decimal(quantity),
    quantityRemaining: new Decimal(quantity),
    costPrice: new Decimal(48),
    expiryDate: expiresOn === null ? null : parseCalendarDay(expiresOn),
    receivedDate,
    status: BatchStatus.ACTIVE,
    createdAt: receivedDate,
    updatedAt: receivedDate,
    product,
  };
}
