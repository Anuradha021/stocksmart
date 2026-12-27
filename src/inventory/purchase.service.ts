import { AuditAction, AuditEntity } from '../backend/constants/auditActions';
import { ErrorCode } from '../backend/constants/errorCodes';
import { SettingKey } from '../backend/constants/settings';
import type { PageQueryDto, PageResponseDto } from '../backend/dto/common.dto';
import {
  toPurchaseResponse,
  type CreatePurchaseDto,
  type PurchaseItemDto,
  type PurchaseResponseDto,
} from '../backend/dto/purchase.dto';
import { BusinessRuleError, PossibleDuplicatePurchaseError } from '../backend/errors/AppError';
import type { IStockChangeListener } from '../alerts/stockChangeListener';
import type { AuditEntry } from '../backend/repositories/auditLog.repository';
import type { IProductRepository } from '../backend/repositories/product.repository';
import type {
  IPurchaseRepository,
  NewPurchaseItemRecord,
  NewPurchaseRecord,
} from '../backend/repositories/purchase.repository';
import type { IUnitOfWork } from '../backend/repositories/unitOfWork';
import type { SettingService } from '../backend/services/setting.service';
import { addMinutes, type IClock } from '../backend/utils/clock';
import { Decimal, sumDecimals } from '../backend/utils/decimal';
import { determineBatchStatus } from '../rules/batchStatus.rules';
import type { ExpiryWindow } from '../rules/expiry.rules';
import { ensureItemCanBePurchased, ensureSupplierIsActive } from '../rules/purchase.rules';
import type { ExpiryWindowService } from './expiryWindow.service';

const MONEY_DECIMAL_PLACES = 2;
const MAX_TOTAL_COST = new Decimal('9999999999.99'); // Size of the totalCost column.

export interface PurchaseServiceDependencies {
  unitOfWork: IUnitOfWork;
  purchaseRepository: IPurchaseRepository;
  settingService: SettingService;
  expiryWindowService: ExpiryWindowService;
  stockChangeListener: IStockChangeListener;
  clock: IClock;
}

export class PurchaseService {
  constructor(private readonly dependencies: PurchaseServiceDependencies) {}

  // One transaction for everything: if any item is invalid, no item adds stock.
  async recordPurchase(userId: string, newPurchase: CreatePurchaseDto): Promise<PurchaseResponseDto> {
    const { unitOfWork, expiryWindowService } = this.dependencies;
    const expiryWindow = await expiryWindowService.getCurrentWindow();
    const duplicatesSince = await this.getDuplicateWindowStart();

    const purchase = await unitOfWork.run(async (repositories) => {
      const { supplierRepository, productRepository, purchaseRepository, auditLogRepository } = repositories;
      // Locking the supplier makes a double-clicked submission wait for the first one, so the
      // duplicate check below can see it.
      ensureSupplierIsActive(await supplierRepository.getByIdForUpdate(newPurchase.supplierId));
      const items = await toItemRecords(productRepository, newPurchase.items, expiryWindow);
      const record = this.toPurchaseRecord(userId, newPurchase, items);
      if (!newPurchase.confirmDuplicate) {
        await ensureNotDuplicate(purchaseRepository, record, duplicatesSince);
      }

      const purchase = toPurchaseResponse(await purchaseRepository.create(record));
      await auditLogRepository.create(toAuditEntry(userId, purchase));
      return purchase;
    });
    // New stock can lift a product back above its limit, which resolves its low-stock alert.
    await this.dependencies.stockChangeListener.onStockChanged(
      newPurchase.items.map((item) => item.productId),
    );
    return purchase;
  }

  async listPurchases(pageQuery: PageQueryDto): Promise<PageResponseDto<PurchaseResponseDto>> {
    const { entries, totalEntries } = await this.dependencies.purchaseRepository.findPage(pageQuery);
    return { entries: entries.map(toPurchaseResponse), ...pageQuery, totalEntries };
  }

  async getPurchase(purchaseId: string): Promise<PurchaseResponseDto> {
    return toPurchaseResponse(await this.dependencies.purchaseRepository.getById(purchaseId));
  }

  private async getDuplicateWindowStart(): Promise<Date> {
    const { settingService, clock } = this.dependencies;
    const windowMinutes = await settingService.getNumber(SettingKey.DUPLICATE_PURCHASE_WINDOW_MINUTES);
    return addMinutes(clock.now(), -windowMinutes);
  }

  private toPurchaseRecord(
    userId: string,
    { supplierId, idempotencyKey }: CreatePurchaseDto,
    items: NewPurchaseItemRecord[],
  ): NewPurchaseRecord {
    return {
      supplierId,
      createdById: userId,
      purchaseDate: this.dependencies.clock.now(),
      totalCost: calculateTotalCost(items),
      idempotencyKey,
      items,
    };
  }
}

async function toItemRecords(
  productRepository: IProductRepository,
  items: PurchaseItemDto[],
  expiryWindow: ExpiryWindow,
): Promise<NewPurchaseItemRecord[]> {
  const records: NewPurchaseItemRecord[] = [];
  for (const item of items) {
    const product = await productRepository.getById(item.productId);
    const quantity = new Decimal(item.quantity);
    ensureItemCanBePurchased({ product, quantity, expiryDate: item.expiryDate }, expiryWindow.today);
    records.push({
      ...item,
      quantity,
      costPrice: new Decimal(item.costPrice),
      batchStatus: determineBatchStatus(
        { product, quantityRemaining: quantity, expiryDate: item.expiryDate },
        expiryWindow,
      ),
    });
  }
  return records;
}

async function ensureNotDuplicate(
  purchaseRepository: IPurchaseRepository,
  { supplierId, items }: NewPurchaseRecord,
  recordedSince: Date,
): Promise<void> {
  const [similarPurchase] = await purchaseRepository.findWithSameItems({
    supplierId,
    recordedSince,
    items: items.map(({ productId, quantity, batchNumber }) => ({ productId, quantity, batchNumber })),
  });
  if (!similarPurchase) return;
  throw new PossibleDuplicatePurchaseError({
    purchaseId: similarPurchase.id,
    purchaseDate: similarPurchase.purchaseDate.toISOString(),
  });
}

function calculateTotalCost(items: NewPurchaseItemRecord[]): Decimal {
  const totalCost = sumDecimals(items.map(({ quantity, costPrice }) => quantity.times(costPrice)));
  if (totalCost.greaterThan(MAX_TOTAL_COST)) {
    throw new BusinessRuleError(
      ErrorCode.PURCHASE_TOTAL_TOO_LARGE,
      `The purchase total ${totalCost} is larger than the allowed ${MAX_TOTAL_COST}`,
    );
  }
  return totalCost.toDecimalPlaces(MONEY_DECIMAL_PLACES);
}

function toAuditEntry(userId: string, purchase: PurchaseResponseDto): AuditEntry {
  return {
    userId,
    action: AuditAction.PURCHASE_RECORDED,
    entity: AuditEntity.PURCHASE,
    entityId: purchase.id,
    newValue: {
      supplier: purchase.supplier.name,
      totalCost: purchase.totalCost,
      items: purchase.items.map(({ productName, quantity, costPrice, batchNumber }) => ({
        productName,
        quantity,
        costPrice,
        batchNumber,
      })),
    },
  };
}
