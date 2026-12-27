import { Router, type RequestHandler } from 'express';
import { SALE_CANCELLER_ROLES, SELLER_ROLES } from '../constants/roles';
import type { SaleController } from '../controllers/sale.controller';
import type { SaleReturnController } from '../controllers/saleReturn.controller';
import { idParamsSchema, pageQuerySchema } from '../dto/common.dto';
import { createSaleSchema } from '../dto/sale.dto';
import { cancelSaleSchema, createSaleReturnSchema } from '../dto/saleReturn.dto';
import { authorize } from '../middleware/authorize';
import { requirePasswordChanged } from '../middleware/requirePasswordChanged';
import { validate } from '../middleware/validate';

export interface SaleControllers {
  saleController: SaleController;
  saleReturnController: SaleReturnController;
}

export function createSaleRouter(
  { saleController, saleReturnController }: SaleControllers,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  const validateId = validate({ params: idParamsSchema });
  router.use(authenticate, requirePasswordChanged);

  router.get('/', validate({ query: pageQuerySchema }), saleController.listSales);
  router.get('/:id', validateId, saleController.getSale);
  router.post(
    '/',
    authorize(...SELLER_ROLES),
    validate({ body: createSaleSchema }),
    saleController.createSale,
  );

  router.get('/:id/returns', validateId, saleReturnController.listReturns);
  router.post(
    '/:id/returns',
    authorize(...SELLER_ROLES),
    validate({ params: idParamsSchema, body: createSaleReturnSchema }),
    saleReturnController.returnItems,
  );
  router.post(
    '/:id/cancel',
    authorize(...SALE_CANCELLER_ROLES),
    validate({ params: idParamsSchema, body: cancelSaleSchema }),
    saleReturnController.cancelSale,
  );

  return router;
}
