import { AlertStatus, AlertType } from '@prisma/client';
import type { AlertCondition } from '../../src/alerts/alertCheck';
import { AlertReconciler } from '../../src/alerts/alertReconciler';
import type { AlertNotice, INotificationService } from '../../src/alerts/notifications/notificationService';
import { FakeClock } from './fakes/FakeClock';
import { InMemoryAlertRepository } from './fakes/InMemoryAlertRepository';

const STOCK_LEVEL_SCOPE = { types: [AlertType.LOW_STOCK, AlertType.OUT_OF_STOCK] };
const MILK_LOW: AlertCondition = {
  type: AlertType.LOW_STOCK,
  productId: 'milk',
  batchId: null,
  message: 'Milk 1L is low on stock',
};

class RecordingChannel implements INotificationService {
  readonly notices: AlertNotice[] = [];

  async notify(notice: AlertNotice): Promise<void> {
    this.notices.push(notice);
  }
}

function setUp() {
  const alertRepository = new InMemoryAlertRepository();
  const channel = new RecordingChannel();
  const clock = new FakeClock();
  return {
    alertRepository,
    channel,
    clock,
    reconciler: new AlertReconciler(alertRepository, [channel], clock),
  };
}

describe('AlertReconciler', () => {
  it('raises an alert for a new condition and tells every channel', async () => {
    const { reconciler, alertRepository, channel } = setUp();

    const changes = await reconciler.reconcile(STOCK_LEVEL_SCOPE, [MILK_LOW]);

    expect(changes).toEqual({ raised: 1, resolved: 0 });
    expect(alertRepository.alerts).toHaveLength(1);
    expect(channel.notices).toEqual([{ type: AlertType.LOW_STOCK, message: 'Milk 1L is low on stock' }]);
  });

  it('S43: creates no duplicate alert when the same check runs twice on the same day', async () => {
    const { reconciler, alertRepository, channel } = setUp();
    await reconciler.reconcile(STOCK_LEVEL_SCOPE, [MILK_LOW]);

    const secondRun = await reconciler.reconcile(STOCK_LEVEL_SCOPE, [MILK_LOW]);

    expect(secondRun).toEqual({ raised: 0, resolved: 0 });
    expect(alertRepository.alerts).toHaveLength(1);
    expect(channel.notices).toHaveLength(1);
  });

  it('S44: resolves the open alert automatically when its condition is gone', async () => {
    const { reconciler, alertRepository } = setUp();
    await reconciler.reconcile(STOCK_LEVEL_SCOPE, [MILK_LOW]);

    const changes = await reconciler.reconcile(STOCK_LEVEL_SCOPE, []);

    expect(changes).toEqual({ raised: 0, resolved: 1 });
    expect(alertRepository.alerts[0]?.status).toBe(AlertStatus.RESOLVED);
  });

  it('reopens the alert when the condition comes back on the same day', async () => {
    const { reconciler, alertRepository } = setUp();
    await reconciler.reconcile(STOCK_LEVEL_SCOPE, [MILK_LOW]);
    await reconciler.reconcile(STOCK_LEVEL_SCOPE, []);

    await reconciler.reconcile(STOCK_LEVEL_SCOPE, [MILK_LOW]);

    expect(alertRepository.alerts).toHaveLength(1);
    expect(alertRepository.alerts[0]?.status).toBe(AlertStatus.OPEN);
  });

  it('leaves alerts of products outside the checked scope alone', async () => {
    const { reconciler, alertRepository } = setUp();
    await reconciler.reconcile(STOCK_LEVEL_SCOPE, [MILK_LOW]);

    await reconciler.reconcile({ ...STOCK_LEVEL_SCOPE, productIds: ['rice'] }, []);

    expect(alertRepository.alerts[0]?.status).toBe(AlertStatus.OPEN);
  });

  it('refreshes the stored message of an open alert without notifying again', async () => {
    const { reconciler, alertRepository, channel } = setUp();
    await reconciler.reconcile(STOCK_LEVEL_SCOPE, [{ ...MILK_LOW, message: 'Milk 1L: 10 left' }]);

    const changes = await reconciler.reconcile(STOCK_LEVEL_SCOPE, [{ ...MILK_LOW, message: 'Milk 1L: 1 left' }]);

    expect(changes).toEqual({ raised: 0, resolved: 0 });
    expect(alertRepository.alerts[0]?.message).toBe('Milk 1L: 1 left');
    expect(channel.notices).toHaveLength(1);
  });

  it('refreshes the message of an acknowledged alert but leaves it acknowledged', async () => {
    const { reconciler, alertRepository, clock } = setUp();
    await reconciler.reconcile(STOCK_LEVEL_SCOPE, [{ ...MILK_LOW, message: 'Milk 1L: 10 left' }]);
    await alertRepository.acknowledge('alert-1', clock.now());

    await reconciler.reconcile(STOCK_LEVEL_SCOPE, [{ ...MILK_LOW, message: 'Milk 1L: 1 left' }]);

    expect(alertRepository.alerts[0]?.status).toBe(AlertStatus.ACKNOWLEDGED);
    expect(alertRepository.alerts[0]?.message).toBe('Milk 1L: 1 left');
  });

  it('keeps an acknowledged alert without raising it again while the condition lasts', async () => {
    const { reconciler, alertRepository, clock } = setUp();
    await reconciler.reconcile(STOCK_LEVEL_SCOPE, [MILK_LOW]);
    await alertRepository.acknowledge('alert-1', clock.now());

    const changes = await reconciler.reconcile(STOCK_LEVEL_SCOPE, [MILK_LOW]);

    expect(changes).toEqual({ raised: 0, resolved: 0 });
    expect(alertRepository.alerts[0]?.status).toBe(AlertStatus.ACKNOWLEDGED);
  });
});
