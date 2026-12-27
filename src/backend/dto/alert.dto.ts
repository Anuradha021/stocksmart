import type { AlertStatus, AlertType } from '@prisma/client';
import type { AlertEntity } from '../repositories/alert.repository';
import { formatCalendarDay } from '../utils/calendarDay';

export interface AlertResponseDto {
  id: string;
  type: AlertType;
  status: AlertStatus;
  message: string;
  product: { id: string; name: string } | null;
  batchNumber: string | null;
  alertDate: string;
  createdAt: string;
  acknowledgedAt: string | null;
}

export interface AlertCheckResponseDto {
  batchStatusesUpdated: number;
  alertsRaised: number;
  alertsResolved: number;
}

export function toAlertResponse(alert: AlertEntity): AlertResponseDto {
  return {
    id: alert.id,
    type: alert.type,
    status: alert.status,
    message: alert.message,
    product: alert.product && { id: alert.product.id, name: alert.product.name },
    batchNumber: alert.batch?.batchNumber ?? null,
    alertDate: formatCalendarDay(alert.alertDate),
    createdAt: alert.createdAt.toISOString(),
    acknowledgedAt: alert.acknowledgedAt?.toISOString() ?? null,
  };
}
