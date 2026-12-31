import type { RequestHandler } from 'express';
import { env } from './config/env';
import { prisma } from './config/database';
import { PrismaAlertRepository } from './repositories/alert.repository';
import { PrismaAuditLogRepository, PrismaAuditLogSearchRepository } from './repositories/auditLog.repository';
import { PrismaCategoryRepository } from './repositories/category.repository';
import { PrismaProductRepository } from './repositories/product.repository';
import { PrismaPurchaseRepository } from './repositories/purchase.repository';
import { PrismaPurchaseReturnRepository } from './repositories/purchaseReturn.repository';
import { PrismaSaleRepository } from './repositories/sale.repository';
import { PrismaSaleReturnRepository } from './repositories/saleReturn.repository';
import { PrismaSalesStatisticsRepository } from './repositories/salesStatistics.repository';
import { PrismaSettingRepository } from './repositories/setting.repository';
import { PrismaStockAdjustmentRepository } from './repositories/stockAdjustment.repository';
import { PrismaStockBatchRepository } from './repositories/stockBatch.repository';
import { PrismaSupplierRepository } from './repositories/supplier.repository';
import { PrismaUnitOfWork } from './repositories/unitOfWork';
import { PrismaUserRepository } from './repositories/user.repository';
import { BcryptPasswordHasher } from './security/passwordHasher';
import { JwtTokenService } from './security/tokenService';
import { SystemClock, type IClock } from './utils/clock';
import { ConsoleLogger, type ILogger } from './utils/logger';
import { AuditLogService } from './services/auditLog.service';
import { AuditLogSearchService } from './services/auditLogSearch.service';
import { AuthService } from './services/auth.service';
import { CategoryService } from './services/category.service';
import { ProductService } from './services/product.service';
import { SettingService } from './services/setting.service';
import { SupplierService } from './services/supplier.service';
import { UserService } from './services/user.service';
import { DiscountLimitService } from '../billing/discounts/discountLimit.service';
import { SaleService } from '../billing/sale.service';
import { ExpiryWindowService } from '../inventory/expiryWindow.service';
import { PurchaseService } from '../inventory/purchase.service';
import { StockService } from '../inventory/stock.service';
import { StockAdjustmentService } from '../inventory/stockAdjustment.service';
import { AlertService } from '../alerts/alert.service';
import { AlertCheckRunner } from '../alerts/alertCheckRunner';
import { AlertReconciler } from '../alerts/alertReconciler';
import { DeadStockCheck } from '../alerts/checks/deadStock.check';
import { ExpiryCheck } from '../alerts/checks/expiry.check';
import { ReorderCheck } from '../alerts/checks/reorder.check';
import { StockLevelCheck } from '../alerts/checks/stockLevel.check';
import {
  createNotificationChannels,
  NotificationChannel,
} from '../alerts/notifications/notificationChannelFactory';
import { StockLevelAlerts } from '../alerts/stockLevelAlerts';
import { BatchStatusService } from '../inventory/batchStatus.service';
import { DeadStockService } from '../inventory/deadStock.service';
import { ProductActivityService } from '../inventory/productActivity.service';
import { ReorderService } from '../inventory/reorder.service';
import { SalesReportService } from '../reports/salesReport.service';
import { StockReportService } from '../reports/stockReport.service';
import { DailyChecks } from '../scheduler/dailyChecks';
import { SaleCancellationService } from '../returns/saleCancellation.service';
import { SaleReturnService } from '../returns/saleReturn.service';
import { PurchaseReturnService } from '../returns/purchaseReturn.service';
import { AlertController } from './controllers/alert.controller';
import { AuditLogController } from './controllers/auditLog.controller';
import { AuthController } from './controllers/auth.controller';
import { CategoryController } from './controllers/category.controller';
import { ProductController } from './controllers/product.controller';
import { PurchaseController } from './controllers/purchase.controller';
import { PurchaseReturnController } from './controllers/purchaseReturn.controller';
import { ReportController } from './controllers/report.controller';
import { SaleController } from './controllers/sale.controller';
import { SaleReturnController } from './controllers/saleReturn.controller';
import { SettingController } from './controllers/setting.controller';
import { StockController } from './controllers/stock.controller';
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
  purchaseController: PurchaseController;
  purchaseReturnController: PurchaseReturnController;
  saleController: SaleController;
  saleReturnController: SaleReturnController;
  stockController: StockController;
  settingController: SettingController;
  auditLogController: AuditLogController;
  alertController: AlertController;
  reportController: ReportController;
  // Used by server.ts to schedule the nightly run; tests call the API instead.
  dailyChecks: DailyChecks;
  logger: ILogger;
}

// The one place where concrete classes are chosen and wired together (composition root).
// Everything else depends on interfaces, so swapping an implementation means editing only this file.
export function createContainer(): AppContainer {
  const repositories = createRepositories();
  const services = createServices(repositories);
  const insightServices = createInsightServices(repositories, services);
  const stockServices = createStockServices(
    repositories,
    services.settingService,
    insightServices.stockLevelAlerts,
  );

  return {
    authenticate: createAuthenticate(services.authService),
    authController: new AuthController(services.authService),
    userController: new UserController(services.userService),
    categoryController: new CategoryController(services.categoryService),
    productController: new ProductController(services.productService),
    supplierController: new SupplierController(services.supplierService),
    purchaseController: new PurchaseController(stockServices.purchaseService),
    purchaseReturnController: new PurchaseReturnController(stockServices.purchaseReturnService),
    saleController: new SaleController(stockServices.saleService),
    saleReturnController: new SaleReturnController(
      stockServices.saleReturnService,
      stockServices.saleCancellationService,
    ),
    stockController: new StockController(stockServices.stockService, stockServices.stockAdjustmentService),
    settingController: new SettingController(services.settingService),
    auditLogController: new AuditLogController(services.auditLogSearchService),
    alertController: new AlertController(insightServices.alertService, insightServices.dailyChecks),
    reportController: new ReportController(
      insightServices.salesReportService,
      insightServices.stockReportService,
    ),
    dailyChecks: insightServices.dailyChecks,
    logger: services.logger,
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
    auditLogSearchRepository: new PrismaAuditLogSearchRepository(prisma),
    purchaseRepository: new PrismaPurchaseRepository(prisma),
    purchaseReturnRepository: new PrismaPurchaseReturnRepository(prisma),
    saleRepository: new PrismaSaleRepository(prisma),
    saleReturnRepository: new PrismaSaleReturnRepository(prisma),
    stockAdjustmentRepository: new PrismaStockAdjustmentRepository(prisma),
    stockBatchRepository: new PrismaStockBatchRepository(prisma),
    alertRepository: new PrismaAlertRepository(prisma),
    salesStatisticsRepository: new PrismaSalesStatisticsRepository(prisma),
  };
}

type Repositories = ReturnType<typeof createRepositories>;

function createServices(repositories: Repositories) {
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
    auditLogService,
    auditLogSearchService: new AuditLogSearchService(repositories.auditLogSearchRepository),
    clock,
    logger: new ConsoleLogger(),
  };
}

type Services = ReturnType<typeof createServices>;

// Tests check alerts through the API, so they do not print them on the console.
function chooseNotificationChannels(): NotificationChannel[] {
  return env.NODE_ENV === 'test' ? [] : [NotificationChannel.CONSOLE];
}

function createInsightServices(repositories: Repositories, services: Services) {
  const { stockBatchRepository, alertRepository, salesStatisticsRepository } = repositories;
  const { settingService, clock, logger } = services;
  const expiryWindowService = new ExpiryWindowService(settingService, clock);
  const productActivityService = new ProductActivityService(
    stockBatchRepository,
    salesStatisticsRepository,
    expiryWindowService,
  );
  const reorderService = new ReorderService(productActivityService, settingService);
  const deadStockService = new DeadStockService(productActivityService, settingService);
  const notificationChannels = createNotificationChannels(chooseNotificationChannels(), logger);
  const alertReconciler = new AlertReconciler(alertRepository, notificationChannels, clock);
  const stockLevelCheck = new StockLevelCheck(stockBatchRepository, expiryWindowService);
  const alertChecks = [
    stockLevelCheck,
    new ExpiryCheck(stockBatchRepository, expiryWindowService),
    new DeadStockCheck(deadStockService),
    new ReorderCheck(reorderService),
  ];

  return {
    stockLevelAlerts: new StockLevelAlerts(stockLevelCheck, alertReconciler, logger),
    alertService: new AlertService(alertRepository, services.auditLogService, clock),
    dailyChecks: new DailyChecks(
      new BatchStatusService(stockBatchRepository, expiryWindowService),
      new AlertCheckRunner(alertChecks, alertReconciler),
    ),
    salesReportService: new SalesReportService(salesStatisticsRepository, stockBatchRepository, clock),
    stockReportService: new StockReportService(reorderService, deadStockService),
  };
}

function createStockServices(
  repositories: Repositories,
  settingService: SettingService,
  stockChangeListener: StockLevelAlerts,
) {
  const clock: IClock = new SystemClock();
  const unitOfWork = new PrismaUnitOfWork(prisma, {
    timeoutMs: env.TRANSACTION_TIMEOUT_MS,
    maxWaitMs: env.TRANSACTION_MAX_WAIT_MS,
  });
  const expiryWindowService = new ExpiryWindowService(settingService, clock);
  const { purchaseRepository, purchaseReturnRepository, stockAdjustmentRepository } = repositories;

  return {
    purchaseService: new PurchaseService({
      unitOfWork,
      purchaseRepository,
      settingService,
      expiryWindowService,
      stockChangeListener,
      clock,
    }),
    saleService: new SaleService({
      unitOfWork,
      saleRepository: repositories.saleRepository,
      discountLimitService: new DiscountLimitService(settingService),
      expiryWindowService,
      stockChangeListener,
      clock,
    }),
    saleReturnService: new SaleReturnService({
      unitOfWork,
      saleRepository: repositories.saleRepository,
      saleReturnRepository: repositories.saleReturnRepository,
      settingService,
      expiryWindowService,
      stockChangeListener,
      clock,
    }),
    saleCancellationService: new SaleCancellationService({
      unitOfWork,
      expiryWindowService,
      stockChangeListener,
      clock,
    }),
    purchaseReturnService: new PurchaseReturnService({
      unitOfWork,
      purchaseReturnRepository,
      expiryWindowService,
      stockChangeListener,
      clock,
    }),
    stockService: new StockService(
      repositories.stockBatchRepository,
      repositories.productRepository,
      expiryWindowService,
    ),
    stockAdjustmentService: new StockAdjustmentService({
      unitOfWork,
      stockAdjustmentRepository,
      expiryWindowService,
      stockChangeListener,
      clock,
    }),
  };
}
