import { ErrorCode } from '../../src/backend/constants/errorCodes';
import { parseCalendarDay } from '../../src/backend/utils/calendarDay';
import { Decimal } from '../../src/backend/utils/decimal';
import {
  allocateQuantity,
  createBatchSelection,
  type SelectableBatch,
} from '../../src/inventory/batchSelection';
import { buildBatch } from '../helpers/batches';

const TODAY = parseCalendarDay('2026-12-19');

function sell(batches: SelectableBatch[], quantity: number, tracksExpiry = true) {
  const sellableBatches = createBatchSelection({ tracksExpiry }).selectSellable(batches, TODAY);
  return allocateQuantity('Milk 1L', sellableBatches, new Decimal(quantity)).map((allocation) => ({
    batchId: allocation.batchId,
    quantity: allocation.quantity.toNumber(),
  }));
}

describe('FEFO: products that track expiry', () => {
  it('S18: takes 5 units from Batch A and 3 from Batch B', () => {
    const batchB = buildBatch({ id: 'B', quantity: 20, expiresOn: '2026-12-28' });
    const batchA = buildBatch({ id: 'A', quantity: 5, expiresOn: '2026-12-20' });

    const allocations = sell([batchB, batchA], 8);

    expect(allocations).toEqual([
      { batchId: 'A', quantity: 5 },
      { batchId: 'B', quantity: 3 },
    ]);
  });

  it('S20: skips a batch that expired yesterday even if its status is still ACTIVE', () => {
    const expiredBatch = buildBatch({ id: 'expired', expiresOn: '2026-12-18' });
    const freshBatch = buildBatch({ id: 'fresh', expiresOn: '2026-12-28' });

    expect(sell([expiredBatch, freshBatch], 2)).toEqual([{ batchId: 'fresh', quantity: 2 }]);
  });

  it('S20: refuses the sale when only expired stock is left', () => {
    const expiredBatch = buildBatch({ expiresOn: '2026-12-18' });

    expect(() => sell([expiredBatch], 1)).toThrow(
      expect.objectContaining({ code: ErrorCode.INSUFFICIENT_STOCK }),
    );
  });

  it('still sells a batch on its expiry date', () => {
    const lastDayBatch = buildBatch({ id: 'last day', expiresOn: '2026-12-19' });

    expect(sell([lastDayBatch], 1)).toEqual([{ batchId: 'last day', quantity: 1 }]);
  });
});

describe('FIFO: products without expiry', () => {
  it('S21: takes from the batch that was received first', () => {
    const product = { tracksExpiry: false };
    const newBatch = buildBatch({
      id: 'new',
      expiresOn: null,
      receivedDate: new Date('2026-12-10'),
      product,
    });
    const oldBatch = buildBatch({
      id: 'old',
      expiresOn: null,
      receivedDate: new Date('2026-12-05'),
      product,
    });

    expect(sell([newBatch, oldBatch], 1, false)).toEqual([{ batchId: 'old', quantity: 1 }]);
  });
});

describe('allocateQuantity', () => {
  it('S19: says how much is available when the stock is not enough', () => {
    const batches = [buildBatch({ quantity: 5 }), buildBatch({ quantity: 2 })];

    expect(() => sell(batches, 8)).toThrow(
      expect.objectContaining({
        code: ErrorCode.INSUFFICIENT_STOCK,
        details: { productName: 'Milk 1L', availableQuantity: 7, requestedQuantity: 8 },
      }),
    );
  });

  it('can sell the last unit and leaves out empty batches', () => {
    const emptyBatch = buildBatch({ id: 'empty', quantity: 0, expiresOn: '2026-12-20' });
    const fullBatch = buildBatch({ id: 'full', quantity: 3 });

    expect(sell([emptyBatch, fullBatch], 3)).toEqual([{ batchId: 'full', quantity: 3 }]);
  });
});
