import type { ILogger } from '../backend/utils/logger';
import type { DailyChecks } from './dailyChecks';
import type { IScheduledJob, IScheduler } from './scheduler';

// Five minutes after midnight, so batches that expired at midnight are already counted as expired.
const DAILY_CHECKS_CRON = '5 0 * * *';

// Runs the checks once now (so alerts are there right after a restart) and then every night.
export function startDailyChecks(
  scheduler: IScheduler,
  dailyChecks: DailyChecks,
  logger: ILogger,
): IScheduledJob {
  const runSafely = () => runDailyChecks(dailyChecks, logger);
  void runSafely();
  return scheduler.schedule(DAILY_CHECKS_CRON, runSafely);
}

// A failed run is logged and the server keeps going; the next run tries again.
async function runDailyChecks(dailyChecks: DailyChecks, logger: ILogger): Promise<void> {
  try {
    const summary = await dailyChecks.run();
    logger.info(
      `Daily checks done: ${summary.alertsRaised} alerts raised, ${summary.alertsResolved} resolved, ` +
        `${summary.batchStatusesUpdated} batch statuses updated`,
    );
  } catch (error) {
    logger.error('Daily checks failed', error);
  }
}
