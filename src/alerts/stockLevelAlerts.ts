import type { ILogger } from '../backend/utils/logger';
import type { AlertReconciler } from './alertReconciler';
import type { StockLevelCheck } from './checks/stockLevel.check';
import type { IStockChangeListener } from './stockChangeListener';

// Re-checks low and out-of-stock alerts for the products a sale or purchase just changed.
export class StockLevelAlerts implements IStockChangeListener {
  constructor(
    private readonly stockLevelCheck: StockLevelCheck,
    private readonly alertReconciler: AlertReconciler,
    private readonly logger: ILogger,
  ) {}

  // The sale or purchase is already saved; an alert problem must not turn it into an error for the
  // user, who might then enter it again. The daily check repairs any alert missed here.
  async onStockChanged(productIds: string[]): Promise<void> {
    try {
      await this.refreshAlerts(productIds);
    } catch (error) {
      this.logger.error(`Could not refresh stock alerts for products ${productIds.join(', ')}`, error);
    }
  }

  private async refreshAlerts(productIds: string[]): Promise<void> {
    const conditions = await this.stockLevelCheck.findConditionsFor(productIds);
    await this.alertReconciler.reconcile({ types: this.stockLevelCheck.alertTypes, productIds }, conditions);
  }
}
