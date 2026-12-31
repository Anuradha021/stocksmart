import { AlertStatus, type AlertType, type Prisma } from '@prisma/client';
import type { DatabaseClient } from '../config/database';
import { NotFoundError } from '../errors/AppError';

const WITH_PRODUCT_AND_BATCH = { product: true, batch: true } as const;
const ACTIVE_STATUSES = [AlertStatus.OPEN, AlertStatus.ACKNOWLEDGED];

export type AlertEntity = Prisma.AlertGetPayload<{ include: typeof WITH_PRODUCT_AND_BATCH }>;

export interface NewAlert {
  type: AlertType;
  productId: string;
  batchId: string | null;
  message: string;
  alertDate: Date;
}

export interface ActiveAlertFilter {
  types?: AlertType[];
  productIds?: string[];
}

export interface AlertMessageUpdate {
  id: string;
  message: string;
}

export interface IAlertRepository {
  /** Alerts that are not resolved yet (OPEN or ACKNOWLEDGED), newest first. */
  findActive(filter?: ActiveAlertFilter): Promise<AlertEntity[]>;
  /**
   * Saves the alert for its day, or reopens that day's copy if it was resolved in between.
   * Returns false when the same alert is already open for that day, so nothing changed.
   */
  openForDay(alert: NewAlert): Promise<boolean>;
  /** Rewrites the stored message of alerts that stay open but whose details changed. */
  updateMessages(updates: AlertMessageUpdate[]): Promise<void>;
  resolve(alertIds: string[], resolvedAt: Date): Promise<void>;
  getById(id: string): Promise<AlertEntity>;
  acknowledge(id: string, acknowledgedAt: Date): Promise<AlertEntity>;
}

export class PrismaAlertRepository implements IAlertRepository {
  constructor(private readonly prisma: DatabaseClient) {}

  findActive({ types, productIds }: ActiveAlertFilter = {}): Promise<AlertEntity[]> {
    return this.prisma.alert.findMany({
      where: {
        status: { in: ACTIVE_STATUSES },
        ...(types && { type: { in: types } }),
        ...(productIds && { productId: { in: productIds } }),
      },
      include: WITH_PRODUCT_AND_BATCH,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
  }

  // The unique index (type, product, batch, day) is the check that still holds when two scheduler
  // runs overlap, so the database itself decides between "insert", "reopen" and "already there".
  async openForDay({ type, productId, batchId, message, alertDate }: NewAlert): Promise<boolean> {
    const savedRows = await this.prisma.$queryRaw<{ id: string }[]>`
      INSERT INTO "Alert" ("id", "type", "status", "message", "productId", "batchId", "alertDate")
      VALUES (gen_random_uuid(), ${type}::"AlertType", 'OPEN', ${message}, ${productId}::uuid,
        ${batchId}::uuid, ${alertDate}::date)
      ON CONFLICT ("type", "productId", "batchId", "alertDate") DO UPDATE
        SET "status" = 'OPEN', "message" = EXCLUDED."message", "acknowledgedAt" = NULL, "resolvedAt" = NULL
        WHERE "Alert"."status" = 'RESOLVED'
      RETURNING "id"`;
    return savedRows.length > 0;
  }

  async updateMessages(updates: AlertMessageUpdate[]): Promise<void> {
    await Promise.all(
      updates.map(({ id, message }) => this.prisma.alert.update({ where: { id }, data: { message } })),
    );
  }

  async resolve(alertIds: string[], resolvedAt: Date): Promise<void> {
    await this.prisma.alert.updateMany({
      where: { id: { in: alertIds } },
      data: { status: AlertStatus.RESOLVED, resolvedAt },
    });
  }

  async getById(id: string): Promise<AlertEntity> {
    const alert = await this.prisma.alert.findUnique({ where: { id }, include: WITH_PRODUCT_AND_BATCH });
    if (!alert) throw new NotFoundError(`Alert with id ${id} not found`);
    return alert;
  }

  acknowledge(id: string, acknowledgedAt: Date): Promise<AlertEntity> {
    return this.prisma.alert.update({
      where: { id },
      data: { status: AlertStatus.ACKNOWLEDGED, acknowledgedAt },
      include: WITH_PRODUCT_AND_BATCH,
    });
  }
}
