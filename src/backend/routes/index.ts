import { Router } from 'express';
import type { AppContainer } from '../container';
import { getHealth } from '../controllers/health.controller';
import { createAuthRouter } from './auth.routes';
import { createUserRouter } from './user.routes';

export function createApiRouter(container: AppContainer): Router {
  const apiRouter = Router();

  apiRouter.get('/health', getHealth);
  apiRouter.use('/auth', createAuthRouter(container.authController, container.authenticate));
  apiRouter.use('/users', createUserRouter(container.userController, container.authenticate));

  return apiRouter;
}
