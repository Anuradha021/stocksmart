import type { SaleResponseDto } from '../../backend/dto/sale.dto';
import type { SaleReturnResponseDto } from '../../backend/dto/saleReturn.dto';
import type { MenuItem } from '../menus/menu';
import { formatMoney } from '../ui/format';
import { pickSale } from './pickers';
import { printBill } from './sale.screens';
import type { ScreenContext } from './screenContext';

const RETURN_REASONS = ['WRONG_ITEM', 'DAMAGED', 'EXPIRED', 'NOT_NEEDED', 'OTHER'] as const;

export const processReturn: MenuItem = {
  label: 'Process return',
  async run(context) {
    const sale = await pickSale(context);
    printBill(context.output, sale);
    const items = await askReturnItems(context, sale);
    const saleReturn = await context.api.post<SaleReturnResponseDto>(`/sales/${sale.id}/returns`, { items });
    context.output.table(
      saleReturn.items.map((item) => ({
        item: item.productName,
        qty: item.qty,
        reason: item.reason,
        outcome: item.outcome,
      })),
    );
    context.output.success(`Refund to the customer: ${formatMoney(saleReturn.refundAmount)}`);
  },
};

export const cancelSale: MenuItem = {
  label: 'Cancel a bill',
  async run(context) {
    const sale = await pickSale(context);
    printBill(context.output, sale);
    const reason = await context.prompter.askText('Reason for cancelling');
    if (!(await context.prompter.confirm(`Cancel bill ${sale.billNumber} and put its stock back?`))) return;
    await context.api.post(`/sales/${sale.id}/cancel`, { reason });
    context.output.success(`Bill ${sale.billNumber} cancelled; stock is back in the same batches`);
  },
};

async function askReturnItems({ prompter }: ScreenContext, sale: SaleResponseDto) {
  const items = [];
  do {
    const item = await prompter.choose(
      'Which item comes back?',
      sale.items.map((saleItem) => ({
        label: `${saleItem.name}  sold ${saleItem.qty}, already returned ${saleItem.returnedQty}`,
        value: saleItem,
      })),
    );
    items.push({
      saleItemId: item.saleItemId,
      quantity: await prompter.askNumber('Quantity'),
      reason: await prompter.choose(
        'Reason',
        RETURN_REASONS.map((reason) => ({ label: reason, value: reason })),
      ),
    });
  } while (await prompter.confirm('Another item?'));
  return items;
}
