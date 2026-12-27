import { Router, type RequestHandler } from 'express';
import { SELLER_ROLES } from '../constants/roles';
import type { SaleController } from '../controllers/sale.controller';
import { idParamsSchema, pageQuerySchema } from '../dto/common.dto';
import { createSaleSchema } from '../dto/sale.dto';
import { authorize } from '../middleware/authorize';
import { requirePasswordChanged } from '../middleware/requirePasswordChanged';
import { validate } from '../middleware/validate';

export function createSaleRouter(saleController: SaleController, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate, requirePasswordChanged);

  router.get('/', validate({ query: pageQuerySchema }), saleController.listSales);
  router.get('/:id', validate({ params: idParamsSchema }), saleController.getSale);
  router.post(
    '/',
    authorize(...SELLER_ROLES),
    validate({ body: createSaleSchema }),
    saleController.createSale,
  );

  return router;
}
