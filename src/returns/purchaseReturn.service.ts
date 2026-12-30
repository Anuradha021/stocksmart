import { AuditAction, AuditEntity } from '../backend/constants/auditActions';
import type { PageQueryDto, PageResponseDto } from '../backend/dto/common.dto';
import {
  toPurchaseReturnResponse,
  type CreatePurchaseReturnDto,
  type PurchaseReturnResponseDto,
} from '../backend/dto/purchaseReturn.dto';
import type { AuditEntry } from '../backend/repositories/auditLog.repository';
import type { IPurchaseReturnRepository } from '../backend/repositories/purchaseReturn.repository';
import type { IUnitOfWork } from '../backend/repositories/unitOfWork';
import type { IClock } from '../backend/utils/clock';
import { Decimal } from '../backend/utils/decimal';
import type { IStockChangeListener } from '../alerts/stockChangeListener';
import { changeBatchQuantity, type ChangedBatch } from '../inventory/changeBatchQuantity';
import type { ExpiryWindowService } from '../inventory/expiryWindow.service';

export interface PurchaseReturnServiceDependencies {
  unitOfWork: IUnitOfWork;
  purchaseReturnRepository: IPurchaseReturnRepository;
  expiryWindowService: ExpiryWindowService;
  stockChangeListener: IStockChangeListener;
  clock: IClock;
}

export class PurchaseReturnService {
  constructor(private readonly dependencies: PurchaseReturnServiceDependencies) {}

  // Also works for a deactivated supplier: the shop may still send old stock back.
  async returnToSupplier(
    userId: string,
    newReturn: CreatePurchaseReturnDto,
  ): Promise<PurchaseReturnResponseDto> {
    const { unitOfWork, stockChangeListener, expiryWindowService, clock } = this.dependencies;
    const expiryWindow = await expiryWindowService.getCurrentWindow();
    const quantity = new Decimal(newReturn.quantity);

    const { purchaseReturn, productId } = await unitOfWork.run(async (repositories) => {
      const { stockBatchRepository, purchaseReturnRepository, auditLogRepository } = repositories;
      const { batchId } = newReturn;
      const changedBatch = await changeBatchQuantity(stockBatchRepository, {
        batchId,
        quantityChange: quantity.negated(),
        expiryWindow,
      });
      const purchaseReturn = toPurchaseReturnResponse(
        await purchaseReturnRepository.create({
          ...newReturn,
          quantity,
          supplierId: await stockBatchRepository.getSupplierId(batchId),
          returnDate: clock.now(),
          createdById: userId,
        }),
      );
      await auditLogRepository.create(toAuditEntry(userId, purchaseReturn, changedBatch));
      return { purchaseReturn, productId: changedBatch.batch.productId };
    });
    // After the transaction, so the alert check reads the saved stock.
    await stockChangeListener.onStockChanged([productId]);
    return purchaseReturn;
  }

  async listReturns(pageQuery: PageQueryDto): Promise<PageResponseDto<PurchaseReturnResponseDto>> {
    const { entries, totalEntries } = await this.dependencies.purchaseReturnRepository.findPage(pageQuery);
    return { entries: entries.map(toPurchaseReturnResponse), ...pageQuery, totalEntries };
  }
}

function toAuditEntry(
  userId: string,
  purchaseReturn: PurchaseReturnResponseDto,
  { previousQuantity, batch }: ChangedBatch,
): AuditEntry {
  const { supplier, productName, batchNumber, quantity, reason } = purchaseReturn;
  return {
    userId,
    action: AuditAction.PURCHASE_RETURNED,
    entity: AuditEntity.PURCHASE_RETURN,
    entityId: purchaseReturn.id,
    oldValue: { quantityRemaining: previousQuantity.toNumber() },
    newValue: { quantityRemaining: batch.quantityRemaining.toNumber() },
    details: { supplier: supplier.name, productName, batchNumber, quantity, reason },
  };
}
