import type { AlertType } from '@prisma/client';

// Something that deserves an alert right now, e.g. "Milk 1L is low on stock".
export interface AlertCondition {
  type: AlertType;
  productId: string;
  batchId: string | null;
  message: string;
}

// One kind of check (stock level, expiry, ...). A new kind of alert is a new class, not a new branch.
export interface IAlertCheck {
  readonly alertTypes: AlertType[];
  findConditions(): Promise<AlertCondition[]>;
}
