import { Router, type RequestHandler } from 'express';
import { STOCK_MANAGER_ROLES, STOCK_RECORD_VIEWER_ROLES } from '../constants/roles';
import type { PurchaseController } from '../controllers/purchase.controller';
import { idParamsSchema, pageQuerySchema } from '../dto/common.dto';
import { createPurchaseSchema } from '../dto/purchase.dto';
import { authorize } from '../middleware/authorize';
import { requirePasswordChanged } from '../middleware/requirePasswordChanged';
import { validate } from '../middleware/validate';

export function createPurchaseRouter(
  purchaseController: PurchaseController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate, requirePasswordChanged, authorize(...STOCK_RECORD_VIEWER_ROLES));

  router.get('/', validate({ query: pageQuerySchema }), purchaseController.listPurchases);
  router.get('/:id', validate({ params: idParamsSchema }), purchaseController.getPurchase);
  router.post(
    '/',
    authorize(...STOCK_MANAGER_ROLES),
    validate({ body: createPurchaseSchema }),
    purchaseController.recordPurchase,
  );

  return router;
}
