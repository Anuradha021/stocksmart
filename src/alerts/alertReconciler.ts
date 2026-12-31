import type { AlertType } from '@prisma/client';
import type {
  AlertEntity,
  AlertMessageUpdate,
  IAlertRepository,
} from '../backend/repositories/alert.repository';
import { toCalendarDay } from '../backend/utils/calendarDay';
import type { IClock } from '../backend/utils/clock';
import type { AlertCondition } from './alertCheck';
import type { INotificationService } from './notifications/notificationService';

export interface AlertScope {
  types: AlertType[];
  // Only these products were checked; alerts of other products are left alone.
  productIds?: string[];
}

export interface AlertChanges {
  raised: number;
  resolved: number;
}

// Brings the saved alerts in line with what a check found: a new condition raises an alert, and an
// alert whose condition is gone resolves on its own. Running it twice changes nothing the second time.
export class AlertReconciler {
  constructor(
    private readonly alertRepository: IAlertRepository,
    // Observer: every channel listed here hears about each new alert.
    private readonly notificationChannels: INotificationService[],
    private readonly clock: IClock,
  ) {}

  async reconcile(scope: AlertScope, conditions: AlertCondition[]): Promise<AlertChanges> {
    const activeAlerts = await this.alertRepository.findActive(scope);
    const activeAlertsByKey = new Map(activeAlerts.map((alert) => [toKey(alert), alert]));
    const currentKeys = new Set(conditions.map(toKey));

    const newConditions = conditions.filter((condition) => !activeAlertsByKey.has(toKey(condition)));
    const messageUpdates = messageUpdatesFor(conditions, activeAlertsByKey);
    const goneAlerts = activeAlerts.filter((alert) => !currentKeys.has(toKey(alert)));

    const raised = await this.raise(newConditions);
    await this.alertRepository.updateMessages(messageUpdates);
    await this.resolve(goneAlerts);
    return { raised, resolved: goneAlerts.length };
  }

  private async raise(conditions: AlertCondition[]): Promise<number> {
    const alertDate = toCalendarDay(this.clock.now());
    let raised = 0;
    for (const condition of conditions) {
      if (!(await this.alertRepository.openForDay({ ...condition, alertDate }))) continue;
      raised += 1;
      await this.notifyAll(condition);
    }
    return raised;
  }

  private async resolve(alerts: AlertEntity[]): Promise<void> {
    if (alerts.length === 0) return;
    await this.alertRepository.resolve(
      alerts.map((alert) => alert.id),
      this.clock.now(),
    );
  }

  private async notifyAll({ type, message }: AlertCondition): Promise<void> {
    for (const channel of this.notificationChannels) await channel.notify({ type, message });
  }
}

// An alert that stays open but whose condition now reads differently (fewer units left, a new order
// quantity) needs its stored message rewritten. It is not raised again, so no channel is notified.
function messageUpdatesFor(
  conditions: AlertCondition[],
  activeAlertsByKey: Map<string, AlertEntity>,
): AlertMessageUpdate[] {
  const updates: AlertMessageUpdate[] = [];
  for (const condition of conditions) {
    const openAlert = activeAlertsByKey.get(toKey(condition));
    if (openAlert && openAlert.message !== condition.message) {
      updates.push({ id: openAlert.id, message: condition.message });
    }
  }
  return updates;
}

// The same product (and batch) with the same type is the same alert.
function toKey({
  type,
  productId,
  batchId,
}: Pick<AlertCondition, 'type' | 'batchId'> & { productId: string | null }): string {
  return `${type}|${productId}|${batchId ?? ''}`;
}
