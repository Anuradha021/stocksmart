import type { CategoryResponseDto } from '../../backend/dto/category.dto';
import type { ProductResponseDto } from '../../backend/dto/product.dto';
import type { MenuItem } from '../menus/menu';
import { formatMoney } from '../ui/format';
import { pickCategory, pickProduct } from './pickers';
import type { ScreenContext } from './screenContext';

const UNITS = ['PIECE', 'PACKET', 'KG', 'LITRE'] as const;

export const listProducts: MenuItem = {
  label: 'List / search products',
  async run({ api, prompter, output }) {
    const search = await prompter.askOptionalText('Name or code contains (empty = all)');
    const products = await api.get<ProductResponseDto[]>('/products', { search });
    output.table(products.map(toProductRow));
  },
};

export const addProduct: MenuItem = {
  label: 'Add product',
  async run(context) {
    const { api, prompter, output } = context;
    const category = await pickCategory(context);
    const product = await api.post<ProductResponseDto>('/products', {
      productCode: await prompter.askText('Product code (e.g. MILK-1L)'),
      name: await prompter.askText('Name'),
      category: category.name,
      unit: await prompter.choose(
        'Unit',
        UNITS.map((unit) => ({ label: unit, value: unit })),
      ),
      sellingPrice: await prompter.askNumber('Selling price, including GST (Rs)'),
      taxRate: await prompter.askOptionalNumber(`GST % (empty = ${category.defaultTaxRate})`),
      tracksExpiry: await prompter.confirm('Does it have an expiry date?', category.tracksExpiryDefault),
      lowStockLimit: await prompter.askOptionalNumber('Low-stock limit (empty = shop default)'),
      leadDays: await prompter.askNumber('Supplier lead days'),
      safetyStock: await prompter.askNumber('Safety stock'),
    });
    output.success(`Added ${product.productCode} ${product.name}`);
  },
};

export const changeProduct: MenuItem = {
  label: 'Change product (price, name, limits)',
  async run(context) {
    const { api, prompter, output } = context;
    const product = await pickProduct(context);
    const field = await prompter.choose('What do you want to change?', [
      { label: `Selling price (now ${formatMoney(product.sellingPrice)})`, value: 'sellingPrice' },
      { label: `GST % (now ${product.taxRate})`, value: 'taxRate' },
      { label: `Low-stock limit (now ${product.lowStockLimit})`, value: 'lowStockLimit' },
      { label: `Lead days (now ${product.leadDays})`, value: 'leadDays' },
      { label: `Safety stock (now ${product.safetyStock})`, value: 'safetyStock' },
      { label: `Name (now ${product.name})`, value: 'name' },
    ]);
    const newValue =
      field === 'name' ? await prompter.askText('New name') : await prompter.askNumber('New value');
    await api.put(`/products/${product.id}`, { [field]: newValue });
    output.success(`${product.name} updated`);
  },
};

export const deactivateProduct: MenuItem = {
  label: 'Deactivate product',
  async run(context) {
    const product = await pickProduct(context, 'ACTIVE');
    if (!(await context.prompter.confirm(`Deactivate ${product.name}? It can no longer be sold.`))) return;
    await context.api.patch(`/products/${product.id}/deactivate`);
    context.output.success(`${product.name} deactivated; its stock stays visible`);
  },
};

export const listCategories: MenuItem = {
  label: 'List categories',
  async run({ api, output }) {
    const categories = await api.get<CategoryResponseDto[]>('/categories');
    output.table(
      categories.map((category) => ({
        name: category.name,
        'GST %': category.defaultTaxRate,
        expiry: category.tracksExpiryDefault ? 'yes' : 'no',
      })),
    );
  },
};

export const addCategory: MenuItem = {
  label: 'Add category',
  async run({ api, prompter, output }: ScreenContext) {
    const category = await api.post<CategoryResponseDto>('/categories', {
      name: await prompter.askText('Name'),
      defaultTaxRate: await prompter.askNumber('Default GST %'),
      tracksExpiryDefault: await prompter.confirm('Do its products usually expire?', true),
    });
    output.success(`Added category ${category.name}`);
  },
};

function toProductRow(product: ProductResponseDto) {
  return {
    code: product.productCode,
    name: product.name,
    category: product.category,
    unit: product.unit,
    price: formatMoney(product.sellingPrice),
    'GST %': product.taxRate,
    status: product.status,
  };
}
