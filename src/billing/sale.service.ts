import { Role } from '@prisma/client';
import { AuditAction, AuditEntity } from '../backend/constants/auditActions';
import type { PageQueryDto, PageResponseDto } from '../backend/dto/common.dto';
import { toSaleResponse, type CreateSaleDto, type SaleResponseDto } from '../backend/dto/sale.dto';
import { ConflictError } from '../backend/errors/AppError';
import type { AuditEntry } from '../backend/repositories/auditLog.repository';
import type {
  ISaleRepository,
  NewSaleItemRecord,
  NewSaleRecord,
} from '../backend/repositories/sale.repository';
import type { IUnitOfWork } from '../backend/repositories/unitOfWork';
import type { IClock } from '../backend/utils/clock';
import { Decimal } from '../backend/utils/decimal';
import type { IStockChangeListener } from '../alerts/stockChangeListener';
import type { ExpiryWindowService } from '../inventory/expiryWindow.service';
import { calculateBill, type BillTotals } from './billCalculator';
import type { DiscountLimitService } from './discounts/discountLimit.service';
import { sellItems, type SaleLine } from './saleLines';

export interface SaleServiceDependencies {
  unitOfWork: IUnitOfWork;
  saleRepository: ISaleRepository;
  discountLimitService: DiscountLimitService;
  expiryWindowService: ExpiryWindowService;
  stockChangeListener: IStockChangeListener;
  clock: IClock;
}

export interface SaleUser {
  id: string;
  role: Role;
}

export class SaleService {
  constructor(private readonly dependencies: SaleServiceDependencies) {}

  // One transaction for everything: if any step fails, no stock leaves and no bill is saved.
  async createSale(seller: SaleUser, newSale: CreateSaleDto): Promise<SaleResponseDto> {
    const { unitOfWork, discountLimitService, expiryWindowService, clock } = this.dependencies;
    const limitPercent = await discountLimitService.getLimitPercent(seller.role);
    const expiryWindow = await expiryWindowService.getCurrentWindow();
    const { type, value } = newSale.discount;

    const sale = await unitOfWork.run(async (repositories) => {
      const { saleRepository, auditLogRepository } = repositories;
      await ensureNotSubmittedBefore(saleRepository, newSale.idempotencyKey);
      const lines = await sellItems(repositories, newSale.items, expiryWindow);
      const totals = calculateBill(lines, { type, value: new Decimal(value), limitPercent });

      const saleDate = clock.now();
      const billNumber = await saleRepository.reserveBillNumber(saleDate.getFullYear());
      const bill = { billNumber, saleDate, soldById: seller.id };
      const sale = toSaleResponse(
        await saleRepository.create({ ...bill, ...toSaleRecord(newSale, lines, totals) }),
      );
      await auditLogRepository.create(toAuditEntry(seller.id, sale));
      return sale;
    });
    // After the transaction, so the check sees the saved stock (the doc: "low-stock alert is raised").
    await this.dependencies.stockChangeListener.onStockChanged(newSale.items.map((item) => item.productId));
    return sale;
  }

  // Staff sees only the bills they made; everyone else sees all bills.
  async listSales(user: SaleUser, pageQuery: PageQueryDto): Promise<PageResponseDto<SaleResponseDto>> {
    const filters = user.role === Role.STAFF ? { soldById: user.id } : {};
    const { entries, totalEntries } = await this.dependencies.saleRepository.findPage(filters, pageQuery);
    return { entries: entries.map(toSaleResponse), ...pageQuery, totalEntries };
  }

  // Staff may open any bill, because a customer can bring back a bill made by another cashier.
  async getSale(saleId: string): Promise<SaleResponseDto> {
    return toSaleResponse(await this.dependencies.saleRepository.getById(saleId));
  }
}

async function ensureNotSubmittedBefore(
  saleRepository: ISaleRepository,
  idempotencyKey: string | undefined,
): Promise<void> {
  if (idempotencyKey === undefined) return;
  const billNumber = await saleRepository.findBillNumberByIdempotencyKey(idempotencyKey);
  if (billNumber === null) return;
  throw new ConflictError(`This sale was already saved as bill ${billNumber}`, { billNumber });
}

function toSaleRecord(
  { discount, paymentMode, idempotencyKey }: CreateSaleDto,
  lines: SaleLine[],
  { lineDiscounts, ...totals }: BillTotals,
): Omit<NewSaleRecord, 'billNumber' | 'saleDate' | 'soldById'> {
  return {
    ...totals,
    discountType: discount.type,
    discountValue: new Decimal(discount.value),
    paymentMode,
    idempotencyKey,
    items: lines.map((line, index) => toSaleItemRecord(line, lineDiscounts[index] ?? new Decimal(0))),
  };
}

// Price, tax rate and batch costs are copied onto the bill, so later changes never alter it.
function toSaleItemRecord(line: SaleLine, discountAmount: Decimal): NewSaleItemRecord {
  const { product, quantity, taxRate, lineTotal, takenStock } = line;
  return {
    productId: product.id,
    quantity,
    unitPrice: product.sellingPrice,
    taxRate,
    lineTotal,
    discountAmount,
    allocations: takenStock.map((taken) => ({
      batchId: taken.batch.id,
      quantity: taken.quantity,
      costPrice: taken.batch.costPrice,
    })),
  };
}

function toAuditEntry(sellerId: string, sale: SaleResponseDto): AuditEntry {
  return {
    userId: sellerId,
    action: AuditAction.SALE_COMPLETED,
    entity: AuditEntity.SALE,
    entityId: sale.id,
    newValue: {
      billNumber: sale.billNumber,
      total: sale.total,
      discountType: sale.discount.type,
      discountAmount: sale.discountAmount,
      paymentMode: sale.paymentMode,
      items: sale.items.map(({ name, qty, unitPrice }) => ({ name, qty, unitPrice })),
    },
  };
}
