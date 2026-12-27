export type TableRow = Record<string, string | number | null>;

// Everything the console client shows goes through this interface, so tests can read it back.
export interface IOutput {
  title(text: string): void;
  info(text: string): void;
  success(text: string): void;
  error(text: string): void;
  table(rows: TableRow[]): void;
}

const COLUMN_GAP = '  ';

export class ConsoleOutput implements IOutput {
  title(text: string): void {
    console.log(`\n=== ${text} ===`);
  }

  info(text: string): void {
    console.log(text);
  }

  success(text: string): void {
    console.log(`✔ ${text}`);
  }

  error(text: string): void {
    console.log(`✖ ${text}`);
  }

  table(rows: TableRow[]): void {
    console.log(formatTable(rows));
  }
}

export function formatTable(rows: TableRow[]): string {
  const [firstRow] = rows;
  if (!firstRow) return '(nothing to show)';
  const columns = Object.keys(firstRow);
  const cells = rows.map((row) => columns.map((column) => String(row[column] ?? '-')));
  const widths = columns.map((column, index) =>
    Math.max(column.length, ...cells.map((rowCells) => rowCells[index]?.length ?? 0)),
  );
  const toLine = (values: string[]) =>
    values
      .map((value, index) => value.padEnd(widths[index] ?? 0))
      .join(COLUMN_GAP)
      .trimEnd();
  return [toLine(columns), toLine(widths.map((width) => '-'.repeat(width))), ...cells.map(toLine)].join('\n');
}
