import type { RequestHandler } from 'express';
import type { SettingService } from '../services/setting.service';
import { getCurrentUser } from '../middleware/authenticate';

export class SettingController {
  constructor(private readonly settingService: SettingService) {}

  getSettings: RequestHandler = async (_req, res) => {
    res.status(200).json(await this.settingService.getAll());
  };

  updateSettings: RequestHandler = async (req, res) => {
    res.status(200).json(await this.settingService.updateSettings(getCurrentUser(res).id, req.body));
  };
}
