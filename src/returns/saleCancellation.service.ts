import { SaleStatus } from '@prisma/client';
import { AuditAction, AuditEntity } from '../backend/constants/auditActions';
import { toSaleResponse, type SaleResponseDto } from '../backend/dto/sale.dto';
import type { CancelSaleDto } from '../backend/dto/saleReturn.dto';
import type { SaleEntity } from '../backend/repositories/sale.repository';
import type { IUnitOfWork } from '../backend/repositories/unitOfWork';
import type { IClock } from '../backend/utils/clock';
import type { ExpiryWindowService } from '../inventory/expiryWindow.service';
import { ensureSaleCanBeCancelled } from '../rules/return.rules';
import { restoreStock } from './restoreStock';

export class SaleCancellationService {
  constructor(
    private readonly unitOfWork: IUnitOfWork,
    private readonly expiryWindowService: ExpiryWindowService,
    private readonly clock: IClock,
  ) {}

  // The bill is kept and marked CANCELLED; every unit goes back to the batch it came from.
  async cancelSale(userId: string, saleId: string, { reason }: CancelSaleDto): Promise<SaleResponseDto> {
    const expiryWindow = await this.expiryWindowService.getCurrentWindow();

    return this.unitOfWork.run(async ({ saleRepository, stockBatchRepository, auditLogRepository }) => {
      const sale = await saleRepository.getByIdForUpdate(saleId);
      ensureSaleCanBeCancelled(sale);

      await restoreStock(stockBatchRepository, collectSoldStock(sale), expiryWindow);
      const cancelledSale = await saleRepository.cancel(saleId, {
        cancelledById: userId,
        cancelledAt: this.clock.now(),
        cancellationReason: reason,
      });
      await auditLogRepository.create({
        userId,
        action: AuditAction.SALE_CANCELLED,
        entity: AuditEntity.SALE,
        entityId: saleId,
        oldValue: { status: sale.status },
        newValue: { status: SaleStatus.CANCELLED },
        details: { billNumber: sale.billNumber, total: sale.total.toNumber(), reason },
      });
      return toSaleResponse(cancelledSale);
    });
  }
}

function collectSoldStock(sale: SaleEntity) {
  return sale.items.flatMap((item) =>
    item.allocations.map(({ batchId, quantity }) => ({ batchId, quantity })),
  );
}
