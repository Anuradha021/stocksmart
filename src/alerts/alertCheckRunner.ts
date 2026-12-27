import type { IAlertCheck } from './alertCheck';
import type { AlertChanges, AlertReconciler } from './alertReconciler';

// Runs every alert check and adds up what changed.
export class AlertCheckRunner {
  constructor(
    private readonly checks: IAlertCheck[],
    private readonly alertReconciler: AlertReconciler,
  ) {}

  async runAll(): Promise<AlertChanges> {
    const total = { raised: 0, resolved: 0 };
    for (const check of this.checks) {
      const changes = await this.alertReconciler.reconcile(
        { types: check.alertTypes },
        await check.findConditions(),
      );
      total.raised += changes.raised;
      total.resolved += changes.resolved;
    }
    return total;
  }
}
