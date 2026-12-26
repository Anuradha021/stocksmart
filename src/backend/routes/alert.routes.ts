import { Router, type RequestHandler } from 'express';
import { ALERT_MANAGER_ROLES } from '../constants/roles';
import type { AlertController } from '../controllers/alert.controller';
import { idParamsSchema } from '../dto/common.dto';
import { authorize } from '../middleware/authorize';
import { requirePasswordChanged } from '../middleware/requirePasswordChanged';
import { validate } from '../middleware/validate';

export function createAlertRouter(alertController: AlertController, authenticate: RequestHandler): Router {
  const router = Router();
  const alertManagersOnly = authorize(...ALERT_MANAGER_ROLES);
  router.use(authenticate, requirePasswordChanged);

  router.get('/', alertController.listAlerts);
  router.patch(
    '/:id/acknowledge',
    alertManagersOnly,
    validate({ params: idParamsSchema }),
    alertController.acknowledgeAlert,
  );
  // Not in the doc's table: the doc says the checks run daily "and on demand", and this is the demand.
  router.post('/run-checks', alertManagersOnly, alertController.runChecks);

  return router;
}
