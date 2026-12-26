import type { Role } from '@prisma/client';
import * as admin from '../screens/admin.screens';
import * as catalogue from '../screens/catalogue.screens';
import { showDashboard } from '../screens/dashboard.screen';
import * as purchases from '../screens/purchase.screens';
import * as returns from '../screens/return.screens';
import * as sales from '../screens/sale.screens';
import * as stock from '../screens/stock.screens';
import * as suppliers from '../screens/supplier.screens';
import { subMenu, type MenuItem } from './menu';

// The menus follow the "Console screens" section of the project doc. Alerts and Reports are added
// when their APIs exist.

const productsAndCategories = subMenu('Manage Products and Categories', [
  catalogue.listProducts,
  catalogue.addProduct,
  catalogue.changeProduct,
  catalogue.deactivateProduct,
  catalogue.listCategories,
  catalogue.addCategory,
]);

const supplierMenu = subMenu('Manage Suppliers', [
  suppliers.listSuppliers,
  suppliers.addSupplier,
  suppliers.changeSupplier,
  suppliers.deactivateSupplier,
  suppliers.showSupplierHistory,
]);

const purchaseMenu = subMenu('Record Purchase / Purchase Return', [
  purchases.recordPurchase,
  purchases.listPurchases,
  purchases.returnToSupplier,
  purchases.listPurchaseReturns,
]);

const stockMenu = subMenu('View Stock and Batches', [stock.viewStock, stock.viewBatches]);
const salesMenu = subMenu('Sales / Billing', [sales.newSale, sales.listSales]);
const returnsMenu = subMenu('Returns and Cancellations', [returns.processReturn, returns.cancelSale]);
const adjustmentMenu = subMenu('Stock Adjustment', [stock.adjustStock, stock.listAdjustments]);

const managerMenu: MenuItem[] = [
  showDashboard,
  productsAndCategories,
  supplierMenu,
  purchaseMenu,
  stockMenu,
  salesMenu,
  returnsMenu,
  adjustmentMenu,
];

const MENU_BY_ROLE: Record<Role, MenuItem[]> = {
  OWNER: [
    ...managerMenu,
    subMenu('Manage Users', [
      admin.listUsers,
      admin.createUser,
      admin.changeUserRole,
      admin.deactivateUser,
      admin.resetPassword,
    ]),
    subMenu('Settings and Audit Logs', [admin.viewSettings, admin.changeSetting, admin.searchAuditLogs]),
  ],
  MANAGER: managerMenu,
  STAFF: [
    showDashboard,
    { ...sales.newSale, label: 'New Sale' },
    { ...returns.processReturn, label: 'Process Return' },
    { ...stock.viewStock, label: 'View Stock' },
    { ...sales.listSales, label: 'My Sales History' },
  ],
  AUDITOR: [
    showDashboard,
    admin.searchAuditLogs,
    { ...stock.listAdjustments, label: 'Stock Adjustment History' },
  ],
};

export function getMenuFor(role: Role): MenuItem[] {
  return MENU_BY_ROLE[role];
}
