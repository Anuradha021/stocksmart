import { Router } from 'express';
import type { AppContainer } from '../container';
import { getHealth } from '../controllers/health.controller';
import { createAlertRouter } from './alert.routes';
import { createAuditLogRouter } from './auditLog.routes';
import { createAuthRouter } from './auth.routes';
import { createCategoryRouter } from './category.routes';
import { createProductRouter } from './product.routes';
import { createPurchaseRouter } from './purchase.routes';
import { createPurchaseReturnRouter } from './purchaseReturn.routes';
import { createReportRouter } from './report.routes';
import { createSaleRouter } from './sale.routes';
import { createSettingRouter } from './setting.routes';
import { createStockRouter } from './stock.routes';
import { createSupplierRouter } from './supplier.routes';
import { createUserRouter } from './user.routes';

export function createApiRouter(container: AppContainer): Router {
  const apiRouter = Router();
  const { authenticate } = container;

  apiRouter.get('/health', getHealth);
  apiRouter.use('/auth', createAuthRouter(container.authController, authenticate));
  apiRouter.use('/users', createUserRouter(container.userController, authenticate));
  apiRouter.use('/categories', createCategoryRouter(container.categoryController, authenticate));
  apiRouter.use('/products', createProductRouter(container.productController, authenticate));
  apiRouter.use('/suppliers', createSupplierRouter(container.supplierController, authenticate));
  apiRouter.use('/purchases', createPurchaseRouter(container.purchaseController, authenticate));
  apiRouter.use(
    '/purchase-returns',
    createPurchaseReturnRouter(container.purchaseReturnController, authenticate),
  );
  apiRouter.use('/sales', createSaleRouter(container, authenticate));
  apiRouter.use('/stock', createStockRouter(container.stockController, authenticate));
  apiRouter.use('/alerts', createAlertRouter(container.alertController, authenticate));
  apiRouter.use('/reports', createReportRouter(container.reportController, authenticate));
  apiRouter.use('/settings', createSettingRouter(container.settingController, authenticate));
  apiRouter.use('/audit-logs', createAuditLogRouter(container.auditLogController, authenticate));

  return apiRouter;
}
