import { Router, type RequestHandler } from 'express';
import type { AuthController } from '../controllers/auth.controller';
import { validate } from '../middleware/validate';
import { changePasswordSchema, loginSchema } from '../dto/auth.dto';

// No requirePasswordChanged here: a user who must change their password still needs
// these routes to change it, see who they are, or log out.
export function createAuthRouter(authController: AuthController, authenticate: RequestHandler): Router {
  const router = Router();

  router.post('/login', validate({ body: loginSchema }), authController.login);
  router.post('/logout', authenticate, authController.logout);
  router.put(
    '/change-password',
    authenticate,
    validate({ body: changePasswordSchema }),
    authController.changePassword,
  );
  router.get('/me', authenticate, authController.getMe);

  return router;
}
