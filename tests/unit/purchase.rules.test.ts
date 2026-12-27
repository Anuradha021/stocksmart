import { ProductStatus, ProductUnit } from '@prisma/client';
import { ErrorCode } from '../../src/backend/constants/errorCodes';
import { parseCalendarDay } from '../../src/backend/utils/calendarDay';
import { Decimal } from '../../src/backend/utils/decimal';
import {
  ensureItemCanBePurchased,
  ensureSupplierIsActive,
  type PurchasedItem,
} from '../../src/rules/purchase.rules';
import { MILK_PRODUCT } from '../helpers/batches';

const TODAY = parseCalendarDay('2026-12-19');
const MILK_ITEM: PurchasedItem = {
  product: MILK_PRODUCT,
  quantity: new Decimal(50),
  expiryDate: parseCalendarDay('2026-12-30'),
};

function checkItem(changes: Partial<PurchasedItem>) {
  return () => ensureItemCanBePurchased({ ...MILK_ITEM, ...changes }, TODAY);
}

describe('ensureItemCanBePurchased', () => {
  it('accepts a valid item', () => {
    expect(checkItem({})).not.toThrow();
  });

  it('S9: accepts a bucket without an expiry date', () => {
    const bucket = { ...MILK_PRODUCT, tracksExpiry: false };

    expect(checkItem({ product: bucket, expiryDate: null })).not.toThrow();
  });

  it('S10: rejects a missing expiry date for a product that tracks expiry', () => {
    expect(checkItem({ expiryDate: null })).toThrow(
      expect.objectContaining({ code: ErrorCode.EXPIRY_DATE_REQUIRED }),
    );
  });

  it.each(['2026-12-18', '2026-12-19'])(
    'S13: rejects the expiry date %s, which is not in the future',
    (day) => {
      expect(checkItem({ expiryDate: parseCalendarDay(day) })).toThrow(
        expect.objectContaining({ code: ErrorCode.EXPIRY_DATE_NOT_IN_FUTURE }),
      );
    },
  );

  it('rejects an inactive product', () => {
    const inactiveProduct = { ...MILK_PRODUCT, status: ProductStatus.INACTIVE };

    expect(checkItem({ product: inactiveProduct })).toThrow(
      expect.objectContaining({ code: ErrorCode.PRODUCT_INACTIVE }),
    );
  });

  it('rejects half a packet', () => {
    expect(checkItem({ quantity: new Decimal(1.5) })).toThrow(
      expect.objectContaining({ code: ErrorCode.FRACTIONAL_QUANTITY_NOT_ALLOWED }),
    );
  });

  it.each([ProductUnit.KG, ProductUnit.LITRE])('accepts 1.5 %s', (unit) => {
    expect(checkItem({ product: { ...MILK_PRODUCT, unit }, quantity: new Decimal(1.5) })).not.toThrow();
  });
});

describe('ensureSupplierIsActive', () => {
  it('S16: rejects an inactive supplier', () => {
    expect(() => ensureSupplierIsActive({ name: 'Fresh Dairy', isActive: false })).toThrow(
      expect.objectContaining({ code: ErrorCode.SUPPLIER_INACTIVE }),
    );
  });
});
