import { Router, type RequestHandler } from 'express';
import { STOCK_MANAGER_ROLES, STOCK_RECORD_VIEWER_ROLES } from '../constants/roles';
import type { StockController } from '../controllers/stock.controller';
import { pageQuerySchema } from '../dto/common.dto';
import { productIdParamsSchema } from '../dto/stock.dto';
import { createStockAdjustmentSchema } from '../dto/stockAdjustment.dto';
import { authorize } from '../middleware/authorize';
import { requirePasswordChanged } from '../middleware/requirePasswordChanged';
import { validate } from '../middleware/validate';

export function createStockRouter(stockController: StockController, authenticate: RequestHandler): Router {
  const router = Router();
  const recordViewersOnly = authorize(...STOCK_RECORD_VIEWER_ROLES);
  router.use(authenticate, requirePasswordChanged);

  router.get('/', stockController.listCurrentStock);
  router.get(
    '/:productId/batches',
    recordViewersOnly,
    validate({ params: productIdParamsSchema }),
    stockController.listBatches,
  );
  router.get(
    '/adjustments',
    recordViewersOnly,
    validate({ query: pageQuerySchema }),
    stockController.listAdjustments,
  );
  router.post(
    '/adjustments',
    authorize(...STOCK_MANAGER_ROLES),
    validate({ body: createStockAdjustmentSchema }),
    stockController.adjustStock,
  );

  return router;
}
