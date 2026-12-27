import type { AlertCheckResponseDto, AlertResponseDto } from '../../backend/dto/alert.dto';
import type { MenuItem } from '../menus/menu';
import { formatDateTime } from '../ui/format';
import type { ScreenContext } from './screenContext';

export const listAlerts: MenuItem = {
  label: 'View alerts',
  async run({ api, output }) {
    const alerts = await api.get<AlertResponseDto[]>('/alerts');
    if (alerts.length === 0) {
      output.info('No open alerts.');
      return;
    }
    output.table(
      alerts.map((alert) => ({
        type: alert.type,
        status: alert.status,
        message: alert.message,
        raised: formatDateTime(alert.createdAt),
      })),
    );
  },
};

export const acknowledgeAlert: MenuItem = {
  label: 'Acknowledge an alert',
  async run(context) {
    const alert = await pickOpenAlert(context);
    await context.api.patch<AlertResponseDto>(`/alerts/${alert.id}/acknowledge`, {});
    context.output.success(`Acknowledged: ${alert.message}`);
  },
};

export const runChecksNow: MenuItem = {
  label: 'Run alert checks now',
  async run({ api, output }) {
    const summary = await api.post<AlertCheckResponseDto>('/alerts/run-checks', {});
    output.success(
      `${summary.alertsRaised} new alerts, ${summary.alertsResolved} resolved, ` +
        `${summary.batchStatusesUpdated} batch statuses updated`,
    );
  },
};

async function pickOpenAlert({ api, prompter, output }: ScreenContext): Promise<AlertResponseDto> {
  const openAlerts = (await api.get<AlertResponseDto[]>('/alerts')).filter(
    (alert) => alert.status === 'OPEN',
  );
  if (openAlerts.length === 0) output.info('No open alerts to acknowledge.');
  return prompter.choose(
    'Alert',
    openAlerts.map((alert) => ({ label: `${alert.type}: ${alert.message}`, value: alert })),
  );
}
