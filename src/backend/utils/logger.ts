// Background work (the scheduler, alerts after a sale) has no HTTP response to report problems in,
// so it writes them here.
export interface ILogger {
  info(message: string): void;
  error(message: string, error: unknown): void;
}

export class ConsoleLogger implements ILogger {
  info(message: string): void {
    console.log(message);
  }

  error(message: string, error: unknown): void {
    console.error(message, error);
  }
}
