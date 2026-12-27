import { formatTable, type IOutput, type TableRow } from '../../../src/cli/ui/output';

// Keeps everything the console client would print, so a test can check it.
export class RecordingOutput implements IOutput {
  readonly lines: string[] = [];

  title(text: string): void {
    this.lines.push(`=== ${text} ===`);
  }

  info(text: string): void {
    this.lines.push(text);
  }

  success(text: string): void {
    this.lines.push(`OK ${text}`);
  }

  error(text: string): void {
    this.lines.push(`ERROR ${text}`);
  }

  table(rows: TableRow[]): void {
    this.lines.push(formatTable(rows));
  }

  text(): string {
    return this.lines.join('\n');
  }
}
