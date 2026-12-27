import type { RequestHandler } from 'express';
import { env } from './config/env';
import { prisma } from './config/database';
import { PrismaUserRepository } from './repositories/user.repository';
import { PrismaAuditLogRepository } from './repositories/auditLog.repository';
import { PrismaSettingRepository } from './repositories/setting.repository';
import { BcryptPasswordHasher } from './security/passwordHasher';
import { JwtTokenService } from './security/tokenService';
import { SystemClock } from './utils/clock';
import { AuditLogService } from './services/auditLog.service';
import { SettingService } from './services/setting.service';
import { AuthService } from './services/auth.service';
import { UserService } from './services/user.service';
import { AuthController } from './controllers/auth.controller';
import { UserController } from './controllers/user.controller';
import { createAuthenticate } from './middleware/authenticate';

export interface AppContainer {
  authenticate: RequestHandler;
  authController: AuthController;
  userController: UserController;
}

// The one place where concrete classes are chosen and wired together (composition root).
// Everything else depends on interfaces, so swapping an implementation means editing only this file.
export function createContainer(): AppContainer {
  const userRepository = new PrismaUserRepository(prisma);
  const passwordHasher = new BcryptPasswordHasher(env.BCRYPT_SALT_ROUNDS);
  const auditLogService = new AuditLogService(new PrismaAuditLogRepository(prisma));

  const authService = new AuthService({
    userRepository,
    passwordHasher,
    tokenService: new JwtTokenService(env.JWT_SECRET, env.JWT_EXPIRES_IN),
    auditLogService,
    settingService: new SettingService(new PrismaSettingRepository(prisma)),
    clock: new SystemClock(),
  });
  const userService = new UserService(userRepository, passwordHasher, auditLogService);

  return {
    authenticate: createAuthenticate(authService),
    authController: new AuthController(authService),
    userController: new UserController(userService),
  };
}
