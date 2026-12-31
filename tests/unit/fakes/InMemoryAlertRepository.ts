import { AlertStatus } from '@prisma/client';
import type {
  ActiveAlertFilter,
  AlertEntity,
  AlertMessageUpdate,
  IAlertRepository,
  NewAlert,
} from '../../../src/backend/repositories/alert.repository';
import { NotFoundError } from '../../../src/backend/errors/AppError';

export class InMemoryAlertRepository implements IAlertRepository {
  readonly alerts: AlertEntity[] = [];

  async findActive({ types, productIds }: ActiveAlertFilter = {}): Promise<AlertEntity[]> {
    return this.alerts.filter(
      (alert) =>
        alert.status !== AlertStatus.RESOLVED &&
        (!types || types.includes(alert.type)) &&
        (!productIds || productIds.includes(alert.productId ?? '')),
    );
  }

  async openForDay(newAlert: NewAlert): Promise<boolean> {
    const sameDay = this.alerts.find((alert) => isSameAlertSameDay(alert, newAlert));
    if (sameDay && sameDay.status !== AlertStatus.RESOLVED) return false;
    if (sameDay) {
      Object.assign(sameDay, { status: AlertStatus.OPEN, message: newAlert.message, resolvedAt: null });
      return true;
    }
    this.alerts.push(buildAlert(newAlert, this.alerts.length + 1));
    return true;
  }

  async updateMessages(updates: AlertMessageUpdate[]): Promise<void> {
    for (const { id, message } of updates) {
      const alert = this.alerts.find((candidate) => candidate.id === id);
      if (alert) alert.message = message;
    }
  }

  async resolve(alertIds: string[], resolvedAt: Date): Promise<void> {
    for (const alert of this.alerts.filter(({ id }) => alertIds.includes(id))) {
      Object.assign(alert, { status: AlertStatus.RESOLVED, resolvedAt });
    }
  }

  async getById(id: string): Promise<AlertEntity> {
    const alert = this.alerts.find((candidate) => candidate.id === id);
    if (!alert) throw new NotFoundError(`Alert with id ${id} not found`);
    return alert;
  }

  async acknowledge(id: string, acknowledgedAt: Date): Promise<AlertEntity> {
    return Object.assign(await this.getById(id), { status: AlertStatus.ACKNOWLEDGED, acknowledgedAt });
  }
}

function isSameAlertSameDay(alert: AlertEntity, newAlert: NewAlert): boolean {
  return (
    alert.type === newAlert.type &&
    alert.productId === newAlert.productId &&
    alert.batchId === newAlert.batchId &&
    alert.alertDate.getTime() === newAlert.alertDate.getTime()
  );
}

function buildAlert(newAlert: NewAlert, number: number): AlertEntity {
  return {
    ...newAlert,
    id: `alert-${number}`,
    status: AlertStatus.OPEN,
    createdAt: new Date(),
    acknowledgedAt: null,
    resolvedAt: null,
    product: null,
    batch: null,
  };
}
