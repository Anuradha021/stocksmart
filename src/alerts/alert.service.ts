import { AlertStatus } from '@prisma/client';
import { AuditAction, AuditEntity } from '../backend/constants/auditActions';
import { ErrorCode } from '../backend/constants/errorCodes';
import { toAlertResponse, type AlertResponseDto } from '../backend/dto/alert.dto';
import { BusinessRuleError } from '../backend/errors/AppError';
import type { IAlertRepository } from '../backend/repositories/alert.repository';
import type { AuditLogService } from '../backend/services/auditLog.service';
import type { IClock } from '../backend/utils/clock';

// What people do with alerts: see the unresolved ones and mark them as seen.
export class AlertService {
  constructor(
    private readonly alertRepository: IAlertRepository,
    private readonly auditLogService: AuditLogService,
    private readonly clock: IClock,
  ) {}

  async listActive(): Promise<AlertResponseDto[]> {
    const alerts = await this.alertRepository.findActive();
    return alerts.map(toAlertResponse);
  }

  // Acknowledging says "someone is on it"; the alert stays visible until its cause is gone.
  async acknowledge(userId: string, alertId: string): Promise<AlertResponseDto> {
    const alert = await this.alertRepository.getById(alertId);
    if (alert.status !== AlertStatus.OPEN) {
      throw new BusinessRuleError(
        ErrorCode.ALERT_NOT_OPEN,
        `Cannot acknowledge alert "${alert.message}" because it is already ${alert.status}`,
      );
    }
    const acknowledged = await this.alertRepository.acknowledge(alert.id, this.clock.now());
    await this.auditLogService.record({
      userId,
      action: AuditAction.ALERT_ACKNOWLEDGED,
      entity: AuditEntity.ALERT,
      entityId: alert.id,
      newValue: { type: alert.type, message: alert.message },
    });
    return toAlertResponse(acknowledged);
  }
}
