import { randomUUID } from 'crypto';
import type { PageResponseDto } from '../../backend/dto/common.dto';
import type { PurchaseResponseDto } from '../../backend/dto/purchase.dto';
import type { PurchaseReturnResponseDto } from '../../backend/dto/purchaseReturn.dto';
import { ApiError } from '../api/apiClient';
import type { MenuItem } from '../menus/menu';
import { formatDateTime, formatMoney } from '../ui/format';
import { pickBatch, pickProduct, pickSupplier } from './pickers';
import type { ScreenContext } from './screenContext';

const POSSIBLE_DUPLICATE_PURCHASE = 'POSSIBLE_DUPLICATE_PURCHASE';
const PURCHASE_RETURN_REASONS = ['EXPIRED', 'DAMAGED', 'OTHER'] as const;

export const recordPurchase: MenuItem = {
  label: 'Record purchase',
  async run(context) {
    const supplier = await pickSupplier(context);
    const items = await askPurchaseItems(context);
    // One key per form: if the same form is sent again, the server saves it only once.
    const purchase = { supplierId: supplier.id, items, idempotencyKey: randomUUID() };
    const saved = await sendPurchase(context, purchase);
    context.output.success(
      `Purchase saved: ${saved.items.length} batch(es), total ${formatMoney(saved.totalCost)}`,
    );
  },
};

export const listPurchases: MenuItem = {
  label: 'Purchase history',
  async run({ api, output }) {
    const { entries } = await api.get<PageResponseDto<PurchaseResponseDto>>('/purchases');
    output.table(
      entries.flatMap((purchase) =>
        purchase.items.map((item) => ({
          date: formatDateTime(purchase.purchaseDate),
          supplier: purchase.supplier.name,
          product: item.productName,
          qty: item.quantity,
          'cost price': formatMoney(item.costPrice),
          batch: item.batchNumber,
          expiry: item.expiryDate,
        })),
      ),
    );
  },
};

export const returnToSupplier: MenuItem = {
  label: 'Return stock to supplier',
  async run(context) {
    const { api, prompter, output } = context;
    const batch = await pickBatch(context);
    const purchaseReturn = await api.post<PurchaseReturnResponseDto>('/purchase-returns', {
      batchId: batch.id,
      quantity: await prompter.askNumber(`Quantity to return (batch has ${batch.quantityRemaining})`),
      reason: await prompter.choose(
        'Reason',
        PURCHASE_RETURN_REASONS.map((reason) => ({ label: reason, value: reason })),
      ),
      note: await prompter.askOptionalText('Note (optional)'),
    });
    output.success(
      `Returned ${purchaseReturn.quantity} of ${purchaseReturn.productName} to ${purchaseReturn.supplier.name}`,
    );
  },
};

export const listPurchaseReturns: MenuItem = {
  label: 'Purchase return history',
  async run({ api, output }) {
    const { entries } = await api.get<PageResponseDto<PurchaseReturnResponseDto>>('/purchase-returns');
    output.table(
      entries.map((purchaseReturn) => ({
        date: formatDateTime(purchaseReturn.returnDate),
        supplier: purchaseReturn.supplier.name,
        product: purchaseReturn.productName,
        batch: purchaseReturn.batchNumber,
        qty: purchaseReturn.quantity,
        reason: purchaseReturn.reason,
      })),
    );
  },
};

async function askPurchaseItems(context: ScreenContext) {
  const items = [];
  do {
    const product = await pickProduct(context, 'ACTIVE');
    items.push({
      productId: product.id,
      quantity: await context.prompter.askNumber(`Quantity (${product.unit})`),
      costPrice: await context.prompter.askNumber('Cost price per unit (Rs)'),
      batchNumber: await context.prompter.askText('Batch number'),
      expiryDate: product.tracksExpiry
        ? await context.prompter.askText('Expiry date (YYYY-MM-DD)')
        : undefined,
    });
  } while (await context.prompter.confirm('Add another item?'));
  return items;
}

// The server warns about a likely duplicate; the user decides whether it really is a second purchase.
async function sendPurchase(context: ScreenContext, purchase: object): Promise<PurchaseResponseDto> {
  try {
    return await context.api.post<PurchaseResponseDto>('/purchases', purchase);
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== POSSIBLE_DUPLICATE_PURCHASE) throw error;
    context.output.error(error.message);
    if (!(await context.prompter.confirm('Save it anyway?'))) throw error;
    return context.api.post<PurchaseResponseDto>('/purchases', { ...purchase, confirmDuplicate: true });
  }
}
