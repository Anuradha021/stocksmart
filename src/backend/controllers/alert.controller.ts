import type { RequestHandler } from 'express';
import type { AlertService } from '../../alerts/alert.service';
import type { DailyChecks } from '../../scheduler/dailyChecks';
import { getCurrentUser } from '../middleware/authenticate';

export class AlertController {
  constructor(
    private readonly alertService: AlertService,
    private readonly dailyChecks: DailyChecks,
  ) {}

  listAlerts: RequestHandler = async (_req, res) => {
    res.status(200).json(await this.alertService.listActive());
  };

  acknowledgeAlert: RequestHandler<{ id: string }> = async (req, res) => {
    const userId = getCurrentUser(res).id;
    res.status(200).json(await this.alertService.acknowledge(userId, req.params.id));
  };

  runChecks: RequestHandler = async (_req, res) => {
    res.status(200).json(await this.dailyChecks.run());
  };
}
