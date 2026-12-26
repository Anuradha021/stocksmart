import type { PageResponseDto } from '../../backend/dto/common.dto';
import type { SaleResponseDto } from '../../backend/dto/sale.dto';
import type { ProductStockResponseDto } from '../../backend/dto/stock.dto';
import type { MenuItem } from '../menus/menu';
import { formatDateTime, formatMoney } from '../ui/format';

export const showDashboard: MenuItem = {
  label: 'Dashboard',
  async run({ api, output, user }) {
    output.info(`Logged in as ${user.name} (${user.role})`);
    const stock = await api.get<ProductStockResponseDto[]>('/stock');
    output.info(`Products: ${stock.length}`);
    if (user.role === 'AUDITOR') return;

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
  },
};
