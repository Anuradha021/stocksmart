import type { AlertCheckResponseDto } from '../backend/dto/alert.dto';
import type { AlertCheckRunner } from '../alerts/alertCheckRunner';
import type { BatchStatusService } from '../inventory/batchStatus.service';

// The daily job from the doc. The scheduler runs it every night, and Owner or Manager can run it on
// demand. Both are safe to repeat: a second run on the same day raises nothing new.
export class DailyChecks {
  constructor(
    private readonly batchStatusService: BatchStatusService,
    private readonly alertCheckRunner: AlertCheckRunner,
  ) {}

  // Statuses first, so the alert checks see today's NEAR_EXPIRY and EXPIRED batches.
  async run(): Promise<AlertCheckResponseDto> {
    const batchStatusesUpdated = await this.batchStatusService.refreshStatuses();
    const { raised, resolved } = await this.alertCheckRunner.runAll();
    return { batchStatusesUpdated, alertsRaised: raised, alertsResolved: resolved };
  }
}
