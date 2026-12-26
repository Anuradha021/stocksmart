import type { AlertResponseDto } from '../../backend/dto/alert.dto';
import type { PageResponseDto } from '../../backend/dto/common.dto';
import type { ProfitReportDto, SalesReportDto } from '../../backend/dto/report.dto';
import type { SaleResponseDto } from '../../backend/dto/sale.dto';
import type { MenuItem } from '../menus/menu';
import { formatDateTime, formatMoney, formatLocalDay } from '../ui/format';
import type { ScreenContext } from './screenContext';

// The doc's dashboard: low stock, expiring items, yesterday's sales and profit, pending reorders and
// recent activity, each shown only to the roles allowed to see it.
export const showDashboard: MenuItem = {
  label: 'Dashboard',
  async run(context) {
    const { output, user } = context;
    output.info(`Logged in as ${user.name} (${user.role})`);
    await showAlertCounts(context);
    if (user.role !== 'STAFF') await showYesterday(context);
    if (user.role !== 'AUDITOR') await showLatestBills(context);
  },
};

async function showAlertCounts({ api, output, user }: ScreenContext): Promise<void> {
  const alerts = await api.get<AlertResponseDto[]>('/alerts');
  const count = (...types: string[]) => alerts.filter((alert) => types.includes(alert.type)).length;
  output.info(`Low or out of stock: ${count('LOW_STOCK', 'OUT_OF_STOCK')}`);
  output.info(`Expiring soon or expired batches: ${count('NEAR_EXPIRY', 'EXPIRED')}`);
  if (user.role === 'OWNER' || user.role === 'MANAGER') {
    output.info(`Pending reorder suggestions: ${count('REORDER_SUGGESTION')}`);
  }
}

async function showYesterday({ api, output }: ScreenContext): Promise<void> {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const day = formatLocalDay(yesterday);
  const sales = await api.get<SalesReportDto>('/reports/sales', { from: day, to: day });
  const profit = await api.get<ProfitReportDto>('/reports/profit', { from: day, to: day });
  output.info(
    `Yesterday: ${sales.billCount} bills, sales ${formatMoney(sales.salesAmount)}, profit ${formatMoney(profit.profit)}`,
  );
}

async function showLatestBills({ api, output }: ScreenContext): Promise<void> {
  const { entries } = await api.get<PageResponseDto<SaleResponseDto>>('/sales', { pageSize: 5 });
  output.info('Latest bills:');
  output.table(
    entries.map((sale) => ({
      bill: sale.billNumber,
      when: formatDateTime(sale.saleDate),
      total: formatMoney(sale.total),
      by: sale.soldBy,
      status: sale.status,
    })),
  );
}
