import { Router, type RequestHandler } from 'express';
import { Role } from '@prisma/client';
import type { SettingController } from '../controllers/setting.controller';
import { updateSettingsSchema } from '../dto/setting.dto';
import { authorize } from '../middleware/authorize';
import { requirePasswordChanged } from '../middleware/requirePasswordChanged';
import { validate } from '../middleware/validate';

export function createSettingRouter(
  settingController: SettingController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate, requirePasswordChanged, authorize(Role.OWNER));

  router.get('/', settingController.getSettings);
  router.put('/', validate({ body: updateSettingsSchema }), settingController.updateSettings);

  return router;
}
