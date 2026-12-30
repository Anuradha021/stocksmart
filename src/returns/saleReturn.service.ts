import { ReturnOutcome, type Role } from '@prisma/client';
import { AuditAction, AuditEntity } from '../backend/constants/auditActions';
import { SettingKey } from '../backend/constants/settings';
import {
  toSaleReturnResponse,
  type CreateSaleReturnDto,
  type SaleReturnResponseDto,
} from '../backend/dto/saleReturn.dto';
import type { AuditEntry } from '../backend/repositories/auditLog.repository';
import type { ISaleRepository, SaleEntity } from '../backend/repositories/sale.repository';
import type {
  ISaleReturnRepository,
  NewSaleReturnItemRecord,
} from '../backend/repositories/saleReturn.repository';
import type { IUnitOfWork } from '../backend/repositories/unitOfWork';
import type { SettingService } from '../backend/services/setting.service';
import type { IClock } from '../backend/utils/clock';
import { Decimal } from '../backend/utils/decimal';
import type { IStockChangeListener } from '../alerts/stockChangeListener';
import type { ExpiryWindowService } from '../inventory/expiryWindow.service';
import { ensureRoleMayReturn, ensureSaleCanBeReturned, isAfterReturnWindow } from '../rules/return.rules';
import { planReturn } from './returnPlan';
import { restoreStock } from './restoreStock';

export interface SaleReturnServiceDependencies {
  unitOfWork: IUnitOfWork;
  saleRepository: ISaleRepository;
  saleReturnRepository: ISaleReturnRepository;
  settingService: SettingService;
  expiryWindowService: ExpiryWindowService;
  stockChangeListener: IStockChangeListener;
  clock: IClock;
}

export interface ReturningUser {
  id: string;
  role: Role;
}

export class SaleReturnService {
  constructor(private readonly dependencies: SaleReturnServiceDependencies) {}

  async returnItems(
    user: ReturningUser,
    saleId: string,
    newReturn: CreateSaleReturnDto,
  ): Promise<SaleReturnResponseDto> {
    const { unitOfWork, stockChangeListener, settingService, expiryWindowService, clock } =
      this.dependencies;
    const expiryWindow = await expiryWindowService.getCurrentWindow();
    const returnWindowDays = await settingService.getNumber(SettingKey.RETURN_WINDOW_DAYS);

    const { saleReturn, restockedProductIds } = await unitOfWork.run(async (repositories) => {
      const { saleRepository, saleReturnRepository, stockBatchRepository, auditLogRepository } = repositories;
      const sale = await saleRepository.getByIdForUpdate(saleId);
      ensureSaleCanBeReturned(sale);
      ensureRoleMayReturn(user.role, sale, expiryWindow.today);

      const plan = planReturn(sale, toRequestedReturns(newReturn), expiryWindow.today);
      const restockedItems = plan.items.filter(({ outcome }) => outcome === ReturnOutcome.RESTOCKED);
      await restoreStock(stockBatchRepository, restockedItems, expiryWindow);
      const saleReturn = toSaleReturnResponse(
        await saleReturnRepository.create({
          saleId,
          returnedById: user.id,
          returnDate: clock.now(),
          refundAmount: plan.refundAmount,
          note: newReturn.note,
          items: plan.items,
        }),
      );
      await saleRepository.updateStatus(saleId, plan.saleStatusAfterReturn);
      const afterReturnWindow = isAfterReturnWindow(sale, expiryWindow.today, returnWindowDays);
      await auditLogRepository.create(toAuditEntry(user.id, saleReturn, afterReturnWindow));
      return { saleReturn, restockedProductIds: productIdsOf(sale, restockedItems) };
    });
    await stockChangeListener.onStockChanged(restockedProductIds);
    return saleReturn;
  }

  async listReturns(saleId: string): Promise<SaleReturnResponseDto[]> {
    const sale = await this.dependencies.saleRepository.getById(saleId);
    const saleReturns = await this.dependencies.saleReturnRepository.findBySale(sale.id);
    return saleReturns.map(toSaleReturnResponse);
  }
}

function toRequestedReturns({ items }: CreateSaleReturnDto) {
  return items.map((item) => ({ ...item, quantity: new Decimal(item.quantity) }));
}

// The distinct products whose stock came back, so their low-stock alerts can be re-checked.
function productIdsOf(sale: SaleEntity, restockedItems: NewSaleReturnItemRecord[]): string[] {
  const restockedSaleItemIds = new Set(restockedItems.map((item) => item.saleItemId));
  const restockedProductIds = sale.items
    .filter((item) => restockedSaleItemIds.has(item.id))
    .map((item) => item.productId);
  return [...new Set(restockedProductIds)];
}

// A return after the window is allowed for a Manager or Owner; the log shows that they approved it.
function toAuditEntry(
  userId: string,
  saleReturn: SaleReturnResponseDto,
  afterReturnWindow: boolean,
): AuditEntry {
  return {
    userId,
    action: AuditAction.SALE_RETURNED,
    entity: AuditEntity.SALE_RETURN,
    entityId: saleReturn.id,
    newValue: {
      billNumber: saleReturn.billNumber,
      refundAmount: saleReturn.refundAmount,
      items: saleReturn.items.map(({ productName, qty, reason, outcome }) => ({
        productName,
        qty,
        reason,
        outcome,
      })),
    },
    details: { afterReturnWindow },
  };
}
