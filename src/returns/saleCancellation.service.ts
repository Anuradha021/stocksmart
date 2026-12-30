import { SaleStatus } from '@prisma/client';
import { AuditAction, AuditEntity } from '../backend/constants/auditActions';
import { toSaleResponse, type SaleResponseDto } from '../backend/dto/sale.dto';
import type { CancelSaleDto } from '../backend/dto/saleReturn.dto';
import type { SaleEntity } from '../backend/repositories/sale.repository';
import type { IUnitOfWork } from '../backend/repositories/unitOfWork';
import type { IClock } from '../backend/utils/clock';
import type { IStockChangeListener } from '../alerts/stockChangeListener';
import type { ExpiryWindowService } from '../inventory/expiryWindow.service';
import { ensureSaleCanBeCancelled } from '../rules/return.rules';
import { restoreStock } from './restoreStock';

export interface SaleCancellationServiceDependencies {
  unitOfWork: IUnitOfWork;
  expiryWindowService: ExpiryWindowService;
  stockChangeListener: IStockChangeListener;
  clock: IClock;
}

export class SaleCancellationService {
  constructor(private readonly dependencies: SaleCancellationServiceDependencies) {}

  // The bill is kept and marked CANCELLED; every unit goes back to the batch it came from.
  async cancelSale(userId: string, saleId: string, { reason }: CancelSaleDto): Promise<SaleResponseDto> {
    const { unitOfWork, stockChangeListener, expiryWindowService, clock } = this.dependencies;
    const expiryWindow = await expiryWindowService.getCurrentWindow();

    const { cancelledSale, productIds } = await unitOfWork.run(
      async ({ saleRepository, stockBatchRepository, auditLogRepository }) => {
        const sale = await saleRepository.getByIdForUpdate(saleId);
        ensureSaleCanBeCancelled(sale);

        await restoreStock(stockBatchRepository, collectSoldStock(sale), expiryWindow);
        const cancelledSale = await saleRepository.cancel(saleId, {
          cancelledById: userId,
          cancelledAt: clock.now(),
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
        return { cancelledSale, productIds: soldProductIds(sale) };
      },
    );
    // After the transaction, so the alert check reads the stock that just came back.
    await stockChangeListener.onStockChanged(productIds);
    return toSaleResponse(cancelledSale);
  }
}

function collectSoldStock(sale: SaleEntity) {
  return sale.items.flatMap((item) =>
    item.allocations.map(({ batchId, quantity }) => ({ batchId, quantity })),
  );
}

// The distinct products whose stock came back, so their low-stock alerts can be re-checked.
function soldProductIds(sale: SaleEntity): string[] {
  return [...new Set(sale.items.map((item) => item.productId))];
}
