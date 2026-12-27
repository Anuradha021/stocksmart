import type { PageResponseDto } from '../../backend/dto/common.dto';
import type { ProductStockResponseDto, StockBatchResponseDto } from '../../backend/dto/stock.dto';
import type { StockAdjustmentResponseDto } from '../../backend/dto/stockAdjustment.dto';
import type { MenuItem } from '../menus/menu';
import { formatDateTime, formatMoney } from '../ui/format';
import { pickBatch, pickProduct } from './pickers';

const ADJUSTMENT_REASONS = ['DAMAGED', 'EXPIRED', 'LOST', 'CORRECTION'] as const;

export const viewStock: MenuItem = {
  label: 'View stock',
  async run({ api, output }) {
    const stock = await api.get<ProductStockResponseDto[]>('/stock');
    output.table(
      stock.map((product) => ({
        code: product.productCode,
        name: product.productName,
        unit: product.unit,
        sellable: product.sellableQuantity,
        expired: product.expiredQuantity,
        'low-stock limit': product.lowStockLimit,
        status: product.status,
      })),
    );
  },
};

export const viewBatches: MenuItem = {
  label: 'View batches of a product',
  async run(context) {
    const product = await pickProduct(context);
    const batches = await context.api.get<StockBatchResponseDto[]>(`/stock/${product.id}/batches`);
    context.output.table(
      batches.map((batch) => ({
        batch: batch.batchNumber,
        left: batch.quantityRemaining,
        received: batch.quantityReceived,
        'cost price': formatMoney(batch.costPrice),
        expiry: batch.expiryDate,
        status: batch.status,
      })),
    );
  },
};

export const adjustStock: MenuItem = {
  label: 'Write off or correct stock',
  async run(context) {
    const { api, prompter, output } = context;
    const batch = await pickBatch(context);
    const reason = await prompter.choose(
      'Reason',
      ADJUSTMENT_REASONS.map((value) => ({ label: value, value })),
    );
    const adjustment = await api.post<StockAdjustmentResponseDto>('/stock/adjustments', {
      batchId: batch.id,
      quantityChange: await prompter.askNumber('Change (negative removes stock, e.g. -3)'),
      reason,
      note: await prompter.askOptionalText('Note (optional)'),
    });
    output.success(
      `${adjustment.productName} batch ${adjustment.batchNumber} changed by ${adjustment.quantityChange}`,
    );
  },
};

export const listAdjustments: MenuItem = {
  label: 'Stock adjustment history',
  async run({ api, output }) {
    const { entries } = await api.get<PageResponseDto<StockAdjustmentResponseDto>>('/stock/adjustments');
    output.table(
      entries.map((adjustment) => ({
        date: formatDateTime(adjustment.adjustedAt),
        product: adjustment.productName,
        batch: adjustment.batchNumber,
        change: adjustment.quantityChange,
        reason: adjustment.reason,
        by: adjustment.adjustedBy,
        note: adjustment.note,
      })),
    );
  },
};
