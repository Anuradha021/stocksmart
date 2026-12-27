import type { SupplierHistoryResponseDto, SupplierResponseDto } from '../../backend/dto/supplier.dto';
import type { MenuItem } from '../menus/menu';
import { formatDateTime, formatMoney } from '../ui/format';
import { pickSupplier } from './pickers';

export const listSuppliers: MenuItem = {
  label: 'List suppliers',
  async run({ api, output }) {
    const suppliers = await api.get<SupplierResponseDto[]>('/suppliers');
    output.table(
      suppliers.map((supplier) => ({
        name: supplier.name,
        phone: supplier.phone,
        email: supplier.email,
        'lead days': supplier.leadDays,
        active: supplier.isActive ? 'yes' : 'no',
      })),
    );
  },
};

export const addSupplier: MenuItem = {
  label: 'Add supplier',
  async run({ api, prompter, output }) {
    const supplier = await api.post<SupplierResponseDto>('/suppliers', {
      name: await prompter.askText('Name'),
      phone: await prompter.askText('Phone'),
      email: await prompter.askOptionalText('Email (optional)'),
      leadDays: await prompter.askNumber('Lead days (days from order to delivery)'),
    });
    output.success(`Added supplier ${supplier.name}`);
  },
};

export const changeSupplier: MenuItem = {
  label: 'Change supplier',
  async run(context) {
    const { api, prompter, output } = context;
    const supplier = await pickSupplier(context);
    const field = await prompter.choose('What do you want to change?', [
      { label: `Phone (now ${supplier.phone})`, value: 'phone' },
      { label: `Email (now ${supplier.email ?? '-'})`, value: 'email' },
      { label: `Lead days (now ${supplier.leadDays})`, value: 'leadDays' },
      { label: `Name (now ${supplier.name})`, value: 'name' },
    ]);
    const newValue =
      field === 'leadDays' ? await prompter.askNumber('New value') : await prompter.askText('New value');
    await api.put(`/suppliers/${supplier.id}`, { [field]: newValue });
    output.success(`${supplier.name} updated`);
  },
};

export const deactivateSupplier: MenuItem = {
  label: 'Deactivate supplier',
  async run(context) {
    const supplier = await pickSupplier(context);
    if (!(await context.prompter.confirm(`Deactivate ${supplier.name}?`))) return;
    await context.api.patch(`/suppliers/${supplier.id}/deactivate`);
    context.output.success(`${supplier.name} deactivated`);
  },
};

export const showSupplierHistory: MenuItem = {
  label: 'Supplier history and prices',
  async run(context) {
    const supplier = await pickSupplier(context);
    const history = await context.api.get<SupplierHistoryResponseDto>(`/suppliers/${supplier.id}/history`);
    context.output.info('Cost prices paid:');
    context.output.table(
      history.priceHistory.map((price) => ({
        date: formatDateTime(price.purchaseDate),
        product: price.productName,
        'cost price': formatMoney(price.costPrice),
      })),
    );
    context.output.info('Returns to this supplier:');
    context.output.table(
      history.purchaseReturns.map((purchaseReturn) => ({
        date: formatDateTime(purchaseReturn.returnDate),
        product: purchaseReturn.productName,
        batch: purchaseReturn.batchNumber,
        qty: purchaseReturn.quantity,
        reason: purchaseReturn.reason,
      })),
    );
  },
};
