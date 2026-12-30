import { AdjustmentReason } from '@prisma/client';
import { AuditAction, AuditEntity } from '../backend/constants/auditActions';
import { ErrorCode } from '../backend/constants/errorCodes';
import type { PageQueryDto, PageResponseDto } from '../backend/dto/common.dto';
import {
  toStockAdjustmentResponse,
  type CreateStockAdjustmentDto,
  type StockAdjustmentResponseDto,
} from '../backend/dto/stockAdjustment.dto';
import { BusinessRuleError } from '../backend/errors/AppError';
import type { AuditEntry } from '../backend/repositories/auditLog.repository';
import type { IStockAdjustmentRepository } from '../backend/repositories/stockAdjustment.repository';
import type { IUnitOfWork } from '../backend/repositories/unitOfWork';
import type { IClock } from '../backend/utils/clock';
import { Decimal } from '../backend/utils/decimal';
import type { IStockChangeListener } from '../alerts/stockChangeListener';
import { changeBatchQuantity, type ChangedBatch } from './changeBatchQuantity';
import type { ExpiryWindowService } from './expiryWindow.service';

export interface StockAdjustmentServiceDependencies {
  unitOfWork: IUnitOfWork;
  stockAdjustmentRepository: IStockAdjustmentRepository;
  expiryWindowService: ExpiryWindowService;
  stockChangeListener: IStockChangeListener;
  clock: IClock;
}

export class StockAdjustmentService {
  constructor(private readonly dependencies: StockAdjustmentServiceDependencies) {}

  async adjustStock(
    userId: string,
    newAdjustment: CreateStockAdjustmentDto,
  ): Promise<StockAdjustmentResponseDto> {
    ensureWriteOffReducesStock(newAdjustment);
    const { unitOfWork, stockChangeListener, expiryWindowService, clock } = this.dependencies;
    const expiryWindow = await expiryWindowService.getCurrentWindow();
    const quantityChange = new Decimal(newAdjustment.quantityChange);

    const { adjustment, productId } = await unitOfWork.run(async (repositories) => {
      const { batchId } = newAdjustment;
      const changedBatch = await changeBatchQuantity(repositories.stockBatchRepository, {
        batchId,
        quantityChange,
        expiryWindow,
      });
      const adjustment = await repositories.stockAdjustmentRepository.create({
        ...newAdjustment,
        quantityChange,
        adjustedById: userId,
        adjustedAt: clock.now(),
      });
      await repositories.auditLogRepository.create(toAuditEntry(userId, newAdjustment, changedBatch));
      return { adjustment, productId: changedBatch.batch.productId };
    });
    // After the transaction, so the alert check reads the saved stock.
    await stockChangeListener.onStockChanged([productId]);
    return toStockAdjustmentResponse(adjustment);
  }

  async listAdjustments(pageQuery: PageQueryDto): Promise<PageResponseDto<StockAdjustmentResponseDto>> {
    const { entries, totalEntries } = await this.dependencies.stockAdjustmentRepository.findPage(pageQuery);
    return { entries: entries.map(toStockAdjustmentResponse), ...pageQuery, totalEntries };
  }
}

// Only a correction (for example after a recount) may add stock.
function ensureWriteOffReducesStock({ reason, quantityChange }: CreateStockAdjustmentDto): void {
  if (reason === AdjustmentReason.CORRECTION || quantityChange < 0) return;
  throw new BusinessRuleError(
    ErrorCode.WRITE_OFF_MUST_REDUCE_STOCK,
    `An adjustment with reason ${reason} must have a negative quantityChange, for example -3`,
  );
}

function toAuditEntry(
  userId: string,
  { reason, note }: CreateStockAdjustmentDto,
  { previousQuantity, batch }: ChangedBatch,
): AuditEntry {
  return {
    userId,
    action: AuditAction.STOCK_ADJUSTED,
    entity: AuditEntity.STOCK_BATCH,
    entityId: batch.id,
    oldValue: { quantityRemaining: previousQuantity.toNumber() },
    newValue: { quantityRemaining: batch.quantityRemaining.toNumber() },
    details: { reason, note, batchNumber: batch.batchNumber, productName: batch.product.name },
  };
}
