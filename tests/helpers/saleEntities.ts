import { randomUUID } from 'crypto';
import { DiscountType, PaymentMode, SaleStatus, type ReturnReason } from '@prisma/client';
import type { SaleEntity } from '../../src/backend/repositories/sale.repository';
import { Decimal } from '../../src/backend/utils/decimal';
import { MILK_PRODUCT, buildBatch } from './batches';

const SELLER = {
  id: randomUUID(),
  name: 'Cashier',
  username: 'cashier1',
  passwordHash: 'hashed',
  role: 'STAFF' as const,
  isActive: true,
  mustChangePassword: false,
  failedLoginAttempts: 0,
  lockedUntil: null,
  tokenVersion: 0,
  createdAt: new Date('2026-12-01'),
  updatedAt: new Date('2026-12-01'),
};

export interface SoldBatch {
  batchId: string;
  quantity: number;
  expiresOn: string;
}

interface SaleLineOptions {
  saleItemId?: string;
  soldBatches: SoldBatch[];
  unitPrice?: number;
  lineDiscount?: number;
  returned?: { batchId: string; quantity: number }[];
}

// A bill with one line of milk, as the sale repository would return it.
export function buildMilkSale(line: SaleLineOptions): SaleEntity {
  const { saleItemId = 'line-1', unitPrice = 60, lineDiscount = 0, returned = [] } = line;
  const quantity = line.soldBatches.reduce((total, { quantity: soldQuantity }) => total + soldQuantity, 0);
  const lineTotal = new Decimal(unitPrice * quantity);
  return {
    id: 'sale-1',
    billNumber: 'SS-2026-000001',
    soldById: SELLER.id,
    saleDate: new Date('2026-12-19T10:00:00'),
    subtotal: lineTotal,
    discountType: DiscountType.NONE,
    discountValue: new Decimal(0),
    discountAmount: new Decimal(lineDiscount),
    taxableValue: lineTotal,
    taxAmount: new Decimal(0),
    total: lineTotal.minus(lineDiscount),
    paymentMode: PaymentMode.CASH,
    status: SaleStatus.COMPLETED,
    idempotencyKey: null,
    cancelledById: null,
    cancelledAt: null,
    cancellationReason: null,
    soldBy: SELLER,
    cancelledBy: null,
    items: [
      {
        id: saleItemId,
        saleId: 'sale-1',
        productId: MILK_PRODUCT.id,
        quantity: new Decimal(quantity),
        unitPrice: new Decimal(unitPrice),
        taxRate: new Decimal(5),
        lineTotal,
        discountAmount: new Decimal(lineDiscount),
        product: MILK_PRODUCT,
        allocations: line.soldBatches.map(({ batchId, quantity: soldQuantity, expiresOn }) => {
          const batch = buildBatch({ id: batchId, expiresOn });
          return {
            id: randomUUID(),
            saleItemId,
            batchId,
            quantity: new Decimal(soldQuantity),
            costPrice: new Decimal(48),
            batch,
          };
        }),
        returnItems: returned.map(({ batchId, quantity: returnedQuantity }) => ({
          id: randomUUID(),
          saleReturnId: randomUUID(),
          saleItemId,
          batchId,
          quantity: new Decimal(returnedQuantity),
          reason: 'NOT_NEEDED' as ReturnReason,
          outcome: 'RESTOCKED' as const,
        })),
      },
    ],
  };
}
