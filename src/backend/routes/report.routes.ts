import { Router, type RequestHandler } from 'express';
import { REORDER_PLANNER_ROLES, REPORT_VIEWER_ROLES } from '../constants/roles';
import type { ReportController } from '../controllers/report.controller';
import { reportPeriodQuerySchema, salesReportQuerySchema, topProductsQuerySchema } from '../dto/report.dto';
import { authorize } from '../middleware/authorize';
import { requirePasswordChanged } from '../middleware/requirePasswordChanged';
import { validate } from '../middleware/validate';

export function createReportRouter(reportController: ReportController, authenticate: RequestHandler): Router {
  const router = Router();
  const reportViewersOnly = authorize(...REPORT_VIEWER_ROLES);
  const periodQuery = validate({ query: reportPeriodQuerySchema });
  router.use(authenticate, requirePasswordChanged);

  router.get(
    '/sales',
    reportViewersOnly,
    validate({ query: salesReportQuerySchema }),
    reportController.getSalesReport,
  );
  router.get('/profit', reportViewersOnly, periodQuery, reportController.getProfitReport);
  router.get('/gst-summary', reportViewersOnly, periodQuery, reportController.getGstSummary);
  router.get('/reorder', authorize(...REORDER_PLANNER_ROLES), reportController.getReorderReport);
  router.get('/dead-stock', reportViewersOnly, reportController.getDeadStockReport);
  router.get(
    '/top-products',
    reportViewersOnly,
    validate({ query: topProductsQuerySchema }),
    reportController.getTopProducts,
  );

  return router;
}
