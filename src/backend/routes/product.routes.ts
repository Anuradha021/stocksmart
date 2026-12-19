import { Router, type RequestHandler } from 'express';
import { CATALOGUE_MANAGER_ROLES } from '../constants/roles';
import type { ProductController } from '../controllers/product.controller';
import { idParamsSchema } from '../dto/common.dto';
import { createProductSchema, listProductsQuerySchema, updateProductSchema } from '../dto/product.dto';
import { authorize } from '../middleware/authorize';
import { requirePasswordChanged } from '../middleware/requirePasswordChanged';
import { validate } from '../middleware/validate';

export function createProductRouter(
  productController: ProductController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  const managersOnly = authorize(...CATALOGUE_MANAGER_ROLES);
  const validateId = validate({ params: idParamsSchema });
  router.use(authenticate, requirePasswordChanged);

  router.get('/', validate({ query: listProductsQuerySchema }), productController.listProducts);
  router.get('/:id', validateId, productController.getProduct);
  router.post('/', managersOnly, validate({ body: createProductSchema }), productController.createProduct);
  router.put(
    '/:id',
    managersOnly,
    validate({ params: idParamsSchema, body: updateProductSchema }),
    productController.updateProduct,
  );
  router.patch('/:id/deactivate', managersOnly, validateId, productController.deactivateProduct);

  return router;
}
