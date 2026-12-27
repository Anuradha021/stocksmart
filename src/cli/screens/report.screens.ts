import type {
  DeadStockDto,
  GstSummaryDto,
  ProfitReportDto,
  ReorderSuggestionDto,
  SalesReportDto,
  TopProductsDto,
} from '../../backend/dto/report.dto';
import type { MenuItem } from '../menus/menu';
import { formatMoney } from '../ui/format';
import type { IPrompter } from '../ui/prompter';

interface PeriodQuery {
  from?: string;
  to?: string;
  [key: string]: string | number | undefined;
}

// Empty answers let the server use its default: the last 30 days.
async function askPeriod(prompter: IPrompter): Promise<PeriodQuery> {
  return {
    from: await prompter.askOptionalText('From date (YYYY-MM-DD, empty = 30 days ago)'),
    to: await prompter.askOptionalText('To date (YYYY-MM-DD, empty = today)'),
  };
}

export const salesReport: MenuItem = {
  label: 'Sales report',
  async run({ api, prompter, output }) {
    const report = await api.get<SalesReportDto>('/reports/sales', await askPeriod(prompter));
    output.info(
      `${report.from} to ${report.to}: ${report.billCount} bills, ${formatMoney(report.salesAmount)}`,
    );
    output.table(
      report.products.map((product) => ({
        product: product.productName,
        sold: product.quantitySold,
        unit: product.unit,
        sales: formatMoney(product.salesAmount),
      })),
    );
  },
};

export const profitReport: MenuItem = {
  label: 'Profit report',
  async run({ api, prompter, output }) {
    const report = await api.get<ProfitReportDto>('/reports/profit', await askPeriod(prompter));
    output.info(
      `${report.from} to ${report.to}: revenue ${formatMoney(report.revenue)} (without GST), ` +
        `cost ${formatMoney(report.cost)}, profit ${formatMoney(report.profit)} (${report.marginPercent}%)`,
    );
    output.table(
      report.products.map((product) => ({
        product: product.productName,
        sold: product.quantitySold,
        revenue: formatMoney(product.revenue),
        cost: formatMoney(product.cost),
        profit: formatMoney(product.profit),
      })),
    );
  },
};

export const gstSummary: MenuItem = {
  label: 'GST summary',
  async run({ api, prompter, output }) {
    const report = await api.get<GstSummaryDto>('/reports/gst-summary', await askPeriod(prompter));
    output.info(`${report.from} to ${report.to}`);
    output.table(
      [...report.rates, { ...report.total, taxRate: 'Total' }].map((row) => ({
        'GST rate': typeof row.taxRate === 'number' ? `${row.taxRate}%` : row.taxRate,
        sales: formatMoney(row.salesAmount),
        taxable: formatMoney(row.taxableValue),
        CGST: formatMoney(row.cgst),
        SGST: formatMoney(row.sgst),
        'total GST': formatMoney(row.totalTax),
      })),
    );
  },
};

export const reorderReport: MenuItem = {
  label: 'Reorder suggestions',
  async run({ api, output }) {
    const suggestions = await api.get<ReorderSuggestionDto[]>('/reports/reorder');
    if (suggestions.length === 0) output.info('Nothing needs reordering right now.');
    output.table(
      suggestions.map((suggestion) => ({
        product: suggestion.productName,
        stock: suggestion.currentStock,
        'sold per day': suggestion.averageDailySales,
        'reorder point': suggestion.reorderPoint,
        order: `${suggestion.orderQuantity} ${suggestion.unit}`,
      })),
    );
  },
};

export const deadStockReport: MenuItem = {
  label: 'Dead stock',
  async run({ api, output }) {
    const deadStock = await api.get<DeadStockDto[]>('/reports/dead-stock');
    if (deadStock.length === 0) output.info('No dead stock.');
    output.table(
      deadStock.map((item) => ({
        product: item.productName,
        'in stock': `${item.quantityInStock} ${item.unit}`,
        'last sale': item.lastSaleDate ?? 'never',
        'days without sale': item.daysWithoutSale,
      })),
    );
  },
};

export const topProducts: MenuItem = {
  label: 'Fast and slow moving items',
  async run({ api, prompter, output }) {
    const report = await api.get<TopProductsDto>('/reports/top-products', await askPeriod(prompter));
    const toRows = (rows: TopProductsDto['fastMoving']) =>
      rows.map((row) => ({ product: row.productName, sold: row.quantitySold, unit: row.unit }));
    output.info('Fast moving:');
    output.table(toRows(report.fastMoving));
    output.info('Slow moving:');
    output.table(toRows(report.slowMoving));
  },
};
