import { randomUUID } from 'crypto';
import type { SaleResponseDto } from '../../backend/dto/sale.dto';
import type { MenuItem } from '../menus/menu';
import type { IOutput } from '../ui/output';
import { formatDateTime, formatMoney } from '../ui/format';
import { pickProduct, pickSale } from './pickers';
import type { ScreenContext } from './screenContext';

const PAYMENT_MODES = ['CASH', 'UPI', 'CARD'] as const;
const DISCOUNT_TYPES = [
  { label: 'No discount', value: 'NONE' },
  { label: 'Percentage of the bill', value: 'PERCENT' },
  { label: 'Flat amount (Rs)', value: 'FLAT' },
  { label: 'Clearance % on items close to expiry', value: 'EXPIRY_CLEARANCE' },
] as const;

export const newSale: MenuItem = {
  label: 'New sale',
  async run(context) {
    const { api, prompter, output } = context;
    const items = await askSaleItems(context);
    const discount = await askDiscount(context);
    const paymentMode = await prompter.choose(
      'Payment mode',
      PAYMENT_MODES.map((mode) => ({ label: mode, value: mode })),
    );
    // One key per bill: pressing enter twice or retrying can never create a second bill.
    const sale = await api.post<SaleResponseDto>('/sales', {
      items,
      discount,
      paymentMode,
      idempotencyKey: randomUUID(),
    });
    printBill(output, sale);
  },
};

export const listSales: MenuItem = {
  label: 'Sales history',
  async run(context) {
    printBill(context.output, await pickSale(context));
  },
};

export function printBill(output: IOutput, sale: SaleResponseDto): void {
  output.title(`Bill ${sale.billNumber}`);
  output.info(`${formatDateTime(sale.saleDate)}   cashier: ${sale.soldBy}   status: ${sale.status}`);
  output.table(
    sale.items.map((item) => ({
      item: item.name,
      qty: item.qty,
      price: formatMoney(item.unitPrice),
      'GST %': item.taxRate,
      total: formatMoney(item.lineTotal),
      returned: item.returnedQty || null,
    })),
  );
  output.info(`Subtotal        ${formatMoney(sale.subtotal)}`);
  output.info(`Discount       -${formatMoney(sale.discountAmount)}`);
  output.info(`Taxable value   ${formatMoney(sale.taxableValue)}`);
  output.info(`CGST            ${formatMoney(sale.cgst)}`);
  output.info(`SGST            ${formatMoney(sale.sgst)}`);
  output.info(`TOTAL           ${formatMoney(sale.total)}   (${sale.paymentMode})`);
  if (sale.cancellation) output.info(`Cancelled by ${sale.cancellation.by}: ${sale.cancellation.reason}`);
}

async function askSaleItems(context: ScreenContext) {
  const items = [];
  do {
    const product = await pickProduct(context, 'ACTIVE');
    items.push({
      productId: product.id,
      quantity: await context.prompter.askNumber(`Quantity (${product.unit})`),
    });
  } while (await context.prompter.confirm('Add another item?'));
  return items;
}

async function askDiscount({ prompter }: ScreenContext) {
  const type = await prompter.choose('Discount', [...DISCOUNT_TYPES]);
  if (type === 'NONE') return { type, value: 0 };
  return { type, value: await prompter.askNumber(type === 'FLAT' ? 'Amount (Rs)' : 'Percent') };
}
