import type { PrismaClient } from '@prisma/client';
import type { DatabaseClient } from '../config/database';
import { PrismaAuditLogRepository, type IAuditLogRepository } from './auditLog.repository';
import { PrismaProductRepository, type IProductRepository } from './product.repository';
import { PrismaPurchaseRepository, type IPurchaseRepository } from './purchase.repository';
import { PrismaPurchaseReturnRepository, type IPurchaseReturnRepository } from './purchaseReturn.repository';
import {
  PrismaStockAdjustmentRepository,
  type IStockAdjustmentRepository,
} from './stockAdjustment.repository';
import { PrismaSaleReturnRepository, type ISaleReturnRepository } from './saleReturn.repository';
import { PrismaSaleRepository, type ISaleRepository } from './sale.repository';
import { PrismaStockBatchRepository, type IStockBatchRepository } from './stockBatch.repository';
import { PrismaSupplierRepository, type ISupplierRepository } from './supplier.repository';

export interface TransactionRepositories {
  auditLogRepository: IAuditLogRepository;
  productRepository: IProductRepository;
  purchaseRepository: IPurchaseRepository;
  purchaseReturnRepository: IPurchaseReturnRepository;
  saleRepository: ISaleRepository;
  saleReturnRepository: ISaleReturnRepository;
  stockAdjustmentRepository: IStockAdjustmentRepository;
  stockBatchRepository: IStockBatchRepository;
  supplierRepository: ISupplierRepository;
}

// Everything done with the given repositories is saved together, or not at all if an error is
// thrown. This lets a service ask for "all or nothing" without knowing about Prisma.
export interface IUnitOfWork {
  run<Result>(work: (repositories: TransactionRepositories) => Promise<Result>): Promise<Result>;
}

export interface TransactionLimits {
  // How long the whole transaction may run before Prisma rolls it back.
  timeoutMs: number;
  // How long to wait for a free connection before the transaction even starts.
  maxWaitMs: number;
}

export class PrismaUnitOfWork implements IUnitOfWork {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly limits: TransactionLimits,
  ) {}

  run<Result>(work: (repositories: TransactionRepositories) => Promise<Result>): Promise<Result> {
    return this.prisma.$transaction((transaction) => work(createRepositoriesFor(transaction)), {
      timeout: this.limits.timeoutMs,
      maxWait: this.limits.maxWaitMs,
    });
  }
}

function createRepositoriesFor(transaction: DatabaseClient): TransactionRepositories {
  return {
    auditLogRepository: new PrismaAuditLogRepository(transaction),
    productRepository: new PrismaProductRepository(transaction),
    purchaseRepository: new PrismaPurchaseRepository(transaction),
    purchaseReturnRepository: new PrismaPurchaseReturnRepository(transaction),
    saleRepository: new PrismaSaleRepository(transaction),
    saleReturnRepository: new PrismaSaleReturnRepository(transaction),
    stockAdjustmentRepository: new PrismaStockAdjustmentRepository(transaction),
    stockBatchRepository: new PrismaStockBatchRepository(transaction),
    supplierRepository: new PrismaSupplierRepository(transaction),
  };
}
