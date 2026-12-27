import { Router, type RequestHandler } from 'express';
import { STOCK_MANAGER_ROLES, STOCK_RECORD_VIEWER_ROLES } from '../constants/roles';
import type { PurchaseReturnController } from '../controllers/purchaseReturn.controller';
import { pageQuerySchema } from '../dto/common.dto';
import { createPurchaseReturnSchema } from '../dto/purchaseReturn.dto';
import { authorize } from '../middleware/authorize';
import { requirePasswordChanged } from '../middleware/requirePasswordChanged';
import { validate } from '../middleware/validate';

export function createPurchaseReturnRouter(
  purchaseReturnController: PurchaseReturnController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate, requirePasswordChanged, authorize(...STOCK_RECORD_VIEWER_ROLES));

  router.get('/', validate({ query: pageQuerySchema }), purchaseReturnController.listReturns);
  router.post(
    '/',
    authorize(...STOCK_MANAGER_ROLES),
    validate({ body: createPurchaseReturnSchema }),
    purchaseReturnController.returnToSupplier,
  );

  return router;
}
