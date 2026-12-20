import { BatchStatus } from '@prisma/client';
import { ErrorCode } from '../../src/backend/constants/errorCodes';
import { NotFoundError } from '../../src/backend/errors/AppError';
import { parseCalendarDay } from '../../src/backend/utils/calendarDay';
import { Decimal } from '../../src/backend/utils/decimal';
import { changeBatchQuantity } from '../../src/inventory/changeBatchQuantity';
import { buildBatch } from '../helpers/batches';
import { InMemoryStockBatchRepository } from './fakes/InMemoryStockBatchRepository';

const EXPIRY_WINDOW = { today: parseCalendarDay('2026-12-19'), alertDays: 7 };

function changeBatchOfTen(quantityChange: number, batchId = 'A') {
  const repository = new InMemoryStockBatchRepository([buildBatch({ id: 'A', quantity: 10 })]);
  return changeBatchQuantity(repository, {
    batchId,
    quantityChange: new Decimal(quantityChange),
    expiryWindow: EXPIRY_WINDOW,
  });
}

describe('changeBatchQuantity', () => {
  it('reports the quantity before and after the change', async () => {
    const { previousQuantity, batch } = await changeBatchOfTen(-3);

    expect([previousQuantity.toNumber(), batch.quantityRemaining.toNumber()]).toEqual([10, 7]);
  });

  it('marks the batch DEPLETED when its last unit leaves', async () => {
    const { batch } = await changeBatchOfTen(-10);

    expect(batch.status).toBe(BatchStatus.DEPLETED);
  });

  it('never lets a batch go below zero', async () => {
    await expect(changeBatchOfTen(-11)).rejects.toMatchObject({
      code: ErrorCode.INSUFFICIENT_STOCK,
      details: { availableQuantity: 10, requestedQuantity: 11 },
    });
  });

  it('refuses half a packet', async () => {
    await expect(changeBatchOfTen(-0.5)).rejects.toMatchObject({
      code: ErrorCode.FRACTIONAL_QUANTITY_NOT_ALLOWED,
    });
  });

  it('reports an unknown batch as not found', async () => {
    await expect(changeBatchOfTen(-1, 'unknown')).rejects.toThrow(NotFoundError);
  });
});
