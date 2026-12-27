import type { Category, Prisma, Product, Supplier } from '@prisma/client';
import { prisma } from '../../src/backend/config/database';

export const MILK = {
  productCode: 'MILK-1L',
  name: 'Milk 1L',
  category: 'DAIRY',
  unit: 'PACKET',
  sellingPrice: 60,
  taxRate: 5,
  tracksExpiry: true,
  lowStockLimit: 10,
  leadDays: 2,
  safetyStock: 15,
} as const;

const DAIRY = { name: 'DAIRY', defaultTaxRate: 5, tracksExpiryDefault: true };

export const FRESH_DAIRY = {
  name: 'Fresh Dairy',
  phone: '9876543210',
  email: 'orders@freshdairy.example',
  leadDays: 2,
};

export function createDairyCategory(): Promise<Category> {
  return prisma.category.create({ data: DAIRY });
}

export function createMilkProduct(overrides: Partial<Prisma.ProductCreateInput> = {}): Promise<Product> {
  return prisma.product.create({
    data: {
      ...MILK,
      category: { connectOrCreate: { where: { name: DAIRY.name }, create: DAIRY } },
      ...overrides,
    },
  });
}

export function createFreshDairySupplier(): Promise<Supplier> {
  return prisma.supplier.create({ data: FRESH_DAIRY });
}
