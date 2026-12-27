import { Router, type RequestHandler } from 'express';
import { CATALOGUE_MANAGER_ROLES, SUPPLIER_VIEWER_ROLES } from '../constants/roles';
import type { SupplierController } from '../controllers/supplier.controller';
import { idParamsSchema } from '../dto/common.dto';
import { createSupplierSchema, updateSupplierSchema } from '../dto/supplier.dto';
import { authorize } from '../middleware/authorize';
import { requirePasswordChanged } from '../middleware/requirePasswordChanged';
import { validate } from '../middleware/validate';

export function createSupplierRouter(
  supplierController: SupplierController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  const managersOnly = authorize(...CATALOGUE_MANAGER_ROLES);
  const validateId = validate({ params: idParamsSchema });
  router.use(authenticate, requirePasswordChanged, authorize(...SUPPLIER_VIEWER_ROLES));

  router.get('/', supplierController.listSuppliers);
  router.get('/:id/history', validateId, supplierController.getSupplierHistory);
  router.post('/', managersOnly, validate({ body: createSupplierSchema }), supplierController.createSupplier);
  router.put(
    '/:id',
    managersOnly,
    validate({ params: idParamsSchema, body: updateSupplierSchema }),
    supplierController.updateSupplier,
  );
  router.patch('/:id/deactivate', managersOnly, validateId, supplierController.deactivateSupplier);

  return router;
}
