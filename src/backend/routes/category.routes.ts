import { Router, type RequestHandler } from 'express';
import { CATALOGUE_MANAGER_ROLES } from '../constants/roles';
import type { CategoryController } from '../controllers/category.controller';
import { createCategorySchema, updateCategorySchema } from '../dto/category.dto';
import { idParamsSchema } from '../dto/common.dto';
import { authorize } from '../middleware/authorize';
import { requirePasswordChanged } from '../middleware/requirePasswordChanged';
import { validate } from '../middleware/validate';

export function createCategoryRouter(
  categoryController: CategoryController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  const managersOnly = authorize(...CATALOGUE_MANAGER_ROLES);
  router.use(authenticate, requirePasswordChanged);

  router.get('/', categoryController.listCategories);
  router.post('/', managersOnly, validate({ body: createCategorySchema }), categoryController.createCategory);
  router.put(
    '/:id',
    managersOnly,
    validate({ params: idParamsSchema, body: updateCategorySchema }),
    categoryController.updateCategory,
  );

  return router;
}
