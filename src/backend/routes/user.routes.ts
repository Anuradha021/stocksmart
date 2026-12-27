import { Router, type RequestHandler } from 'express';
import { Role } from '@prisma/client';
import type { UserController } from '../controllers/user.controller';
import { authorize } from '../middleware/authorize';
import { requirePasswordChanged } from '../middleware/requirePasswordChanged';
import { validate } from '../middleware/validate';
import { idParamsSchema } from '../dto/common.dto';
import { createUserSchema, resetPasswordSchema, updateUserSchema } from '../dto/user.dto';

export function createUserRouter(userController: UserController, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate, requirePasswordChanged, authorize(Role.OWNER));

  router.post('/', validate({ body: createUserSchema }), userController.createUser);
  router.get('/', userController.listUsers);
  router.put('/:id', validate({ params: idParamsSchema, body: updateUserSchema }), userController.updateUser);
  router.patch('/:id/deactivate', validate({ params: idParamsSchema }), userController.deactivateUser);
  router.post(
    '/:id/reset-password',
    validate({ params: idParamsSchema, body: resetPasswordSchema }),
    userController.resetUserPassword,
  );

  return router;
}
