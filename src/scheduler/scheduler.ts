import cron from 'node-cron';

export interface IScheduledJob {
  stop(): Promise<void>;
}

// Our own small interface around node-cron, so the rest of the code never imports the library.
export interface IScheduler {
  schedule(cronExpression: string, task: () => Promise<void>): IScheduledJob;
}

export class CronScheduler implements IScheduler {
  schedule(cronExpression: string, task: () => Promise<void>): IScheduledJob {
    // noOverlap: if yesterday's run is somehow still busy, today's waits instead of running twice.
    const scheduledTask = cron.schedule(cronExpression, task, { noOverlap: true });
    return {
      stop: async () => {
        await scheduledTask.stop();
      },
    };
  }
}
