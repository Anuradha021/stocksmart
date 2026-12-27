import { Router, type RequestHandler } from 'express';
import { AUDIT_LOG_VIEWER_ROLES } from '../constants/roles';
import type { AuditLogController } from '../controllers/auditLog.controller';
import { searchAuditLogsQuerySchema } from '../dto/auditLog.dto';
import { authorize } from '../middleware/authorize';
import { requirePasswordChanged } from '../middleware/requirePasswordChanged';
import { validate } from '../middleware/validate';

export function createAuditLogRouter(
  auditLogController: AuditLogController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate, requirePasswordChanged, authorize(...AUDIT_LOG_VIEWER_ROLES));

  router.get('/', validate({ query: searchAuditLogsQuerySchema }), auditLogController.searchAuditLogs);

  return router;
}
