import type { ILogger } from '../../backend/utils/logger';
import { ConsoleNotificationService } from './consoleNotification.service';
import type { INotificationService } from './notificationService';

// Email and WhatsApp are optional in the doc; each would be one more entry here and one new class.
export const NotificationChannel = {
  CONSOLE: 'CONSOLE',
} as const;

export type NotificationChannel = (typeof NotificationChannel)[keyof typeof NotificationChannel];

const CHANNEL_BUILDERS: Record<NotificationChannel, (logger: ILogger) => INotificationService> = {
  CONSOLE: (logger) => new ConsoleNotificationService(logger),
};

// Factory: callers name the channels they want and never construct one themselves.
export function createNotificationChannels(
  channels: NotificationChannel[],
  logger: ILogger,
): INotificationService[] {
  return channels.map((channel) => CHANNEL_BUILDERS[channel](logger));
}
