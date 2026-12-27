import type { RequestHandler } from 'express';
import { env } from './config/env';
import { prisma } from './config/database';
import { PrismaAuditLogRepository } from './repositories/auditLog.repository';
import { PrismaCategoryRepository } from './repositories/category.repository';
import { PrismaProductRepository } from './repositories/product.repository';
import { PrismaSettingRepository } from './repositories/setting.repository';
import { PrismaSupplierRepository } from './repositories/supplier.repository';
import { PrismaUserRepository } from './repositories/user.repository';
import { BcryptPasswordHasher } from './security/passwordHasher';
import { JwtTokenService } from './security/tokenService';
import { SystemClock } from './utils/clock';
import { AuditLogService } from './services/auditLog.service';
import { AuditLogSearchService } from './services/auditLogSearch.service';
import { AuthService } from './services/auth.service';
import { CategoryService } from './services/category.service';
import { ProductService } from './services/product.service';
import { SettingService } from './services/setting.service';
import { SupplierService } from './services/supplier.service';
import { UserService } from './services/user.service';
import { AuditLogController } from './controllers/auditLog.controller';
import { AuthController } from './controllers/auth.controller';
import { CategoryController } from './controllers/category.controller';
import { ProductController } from './controllers/product.controller';
import { SettingController } from './controllers/setting.controller';
import { SupplierController } from './controllers/supplier.controller';
import { UserController } from './controllers/user.controller';
import { createAuthenticate } from './middleware/authenticate';

export interface AppContainer {
  authenticate: RequestHandler;
  authController: AuthController;
  userController: UserController;
  categoryController: CategoryController;
  productController: ProductController;
  supplierController: SupplierController;
  settingController: SettingController;
  auditLogController: AuditLogController;
}

// The one place where concrete classes are chosen and wired together (composition root).
// Everything else depends on interfaces, so swapping an implementation means editing only this file.
export function createContainer(): AppContainer {
  const services = createServices(createRepositories());

  return {
    authenticate: createAuthenticate(services.authService),
    authController: new AuthController(services.authService),
    userController: new UserController(services.userService),
    categoryController: new CategoryController(services.categoryService),
    productController: new ProductController(services.productService),
    supplierController: new SupplierController(services.supplierService),
    settingController: new SettingController(services.settingService),
    auditLogController: new AuditLogController(services.auditLogSearchService),
  };
}

function createRepositories() {
  return {
    userRepository: new PrismaUserRepository(prisma),
    categoryRepository: new PrismaCategoryRepository(prisma),
    productRepository: new PrismaProductRepository(prisma),
    supplierRepository: new PrismaSupplierRepository(prisma),
    settingRepository: new PrismaSettingRepository(prisma),
    auditLogRepository: new PrismaAuditLogRepository(prisma),
  };
}

function createServices(repositories: ReturnType<typeof createRepositories>) {
  const { userRepository, categoryRepository, productRepository } = repositories;
  const passwordHasher = new BcryptPasswordHasher(env.BCRYPT_SALT_ROUNDS);
  const tokenService = new JwtTokenService(env.JWT_SECRET, env.JWT_EXPIRES_IN);
  const clock = new SystemClock();
  const auditLogService = new AuditLogService(repositories.auditLogRepository);
  const settingService = new SettingService(repositories.settingRepository, auditLogService);

  return {
    authService: new AuthService({
      userRepository,
      passwordHasher,
      tokenService,
      auditLogService,
      settingService,
      clock,
    }),
    userService: new UserService(userRepository, passwordHasher, auditLogService),
    categoryService: new CategoryService(categoryRepository, auditLogService),
    productService: new ProductService({
      productRepository,
      categoryRepository,
      settingService,
      auditLogService,
    }),
    supplierService: new SupplierService(repositories.supplierRepository, auditLogService),
    settingService,
    auditLogSearchService: new AuditLogSearchService(repositories.auditLogRepository),
  };
}
