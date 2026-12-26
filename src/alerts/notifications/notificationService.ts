import type { AlertType } from '@prisma/client';

export interface AlertNotice {
  type: AlertType;
  message: string;
}

// Every channel (console, later email or WhatsApp) looks the same to the alert engine.
export interface INotificationService {
  notify(notice: AlertNotice): Promise<void>;
}
