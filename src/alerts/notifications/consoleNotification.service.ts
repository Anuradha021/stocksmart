import type { ILogger } from '../../backend/utils/logger';
import type { AlertNotice, INotificationService } from './notificationService';

// Adapter: turns an alert into a line on the server console.
export class ConsoleNotificationService implements INotificationService {
  constructor(private readonly logger: ILogger) {}

  async notify({ type, message }: AlertNotice): Promise<void> {
    this.logger.info(`[ALERT ${type}] ${message}`);
  }
}
