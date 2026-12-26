import type { CategoryResponseDto } from '../../backend/dto/category.dto';
import type { ProductResponseDto } from '../../backend/dto/product.dto';
import type { SaleResponseDto } from '../../backend/dto/sale.dto';
import type { StockBatchResponseDto } from '../../backend/dto/stock.dto';
import type { SupplierResponseDto } from '../../backend/dto/supplier.dto';
import type { PageResponseDto } from '../../backend/dto/common.dto';
import { formatDateTime, formatMoney } from '../ui/format';
import type { ScreenContext } from './screenContext';

// Helpers that let the user pick a record from a list, so nobody has to type an id.

export async function pickProduct(context: ScreenContext, status?: 'ACTIVE'): Promise<ProductResponseDto> {
  const { api, prompter, output } = context;
  const search = await prompter.askOptionalText('Product name or code (empty = all)');
  const products = await api.get<ProductResponseDto[]>('/products', { search, status });
  if (products.length === 0) {
    output.info('No product matches. Try another search.');
    return pickProduct(context, status);
  }
  return prompter.choose(
    'Choose a product',
    products.map((product) => ({
      label: `${product.productCode}  ${product.name}  ${formatMoney(product.sellingPrice)}  ${product.status}`,
      value: product,
    })),
  );
}

export async function pickCategory({ api, prompter }: ScreenContext): Promise<CategoryResponseDto> {
  const categories = await api.get<CategoryResponseDto[]>('/categories');
  return prompter.choose(
    'Choose a category',
    categories.map((category) => ({ label: category.name, value: category })),
  );
}

export async function pickSupplier({ api, prompter }: ScreenContext): Promise<SupplierResponseDto> {
  const suppliers = await api.get<SupplierResponseDto[]>('/suppliers');
  return prompter.choose(
    'Choose a supplier',
    suppliers.map((supplier) => ({
      label: `${supplier.name}  ${supplier.phone}${supplier.isActive ? '' : '  (inactive)'}`,
      value: supplier,
    })),
  );
}

export async function pickBatch(context: ScreenContext): Promise<StockBatchResponseDto> {
  const product = await pickProduct(context);
  const batches = await context.api.get<StockBatchResponseDto[]>(`/stock/${product.id}/batches`);
  return context.prompter.choose(
    `Choose a batch of ${product.name}`,
    batches.map((batch) => ({
      label: `${batch.batchNumber}  left ${batch.quantityRemaining}  expires ${batch.expiryDate ?? '-'}  ${batch.status}`,
      value: batch,
    })),
  );
}

export async function pickSale({ api, prompter }: ScreenContext): Promise<SaleResponseDto> {
  const { entries } = await api.get<PageResponseDto<SaleResponseDto>>('/sales', { pageSize: 20 });
  return prompter.choose(
    'Choose a bill (newest first)',
    entries.map((sale) => ({
      label: `${sale.billNumber}  ${formatDateTime(sale.saleDate)}  ${formatMoney(sale.total)}  ${sale.status}`,
      value: sale,
    })),
  );
}
