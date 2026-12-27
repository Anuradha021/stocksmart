import { formatTable } from '../../../src/cli/ui/output';

describe('formatTable', () => {
  it('lines up the columns under their headers', () => {
    const table = formatTable([
      { name: 'Milk 1L', qty: 3 },
      { name: 'Rice', qty: 1.5 },
    ]);

    expect(table.split('\n')).toEqual(['name     qty', '-------  ---', 'Milk 1L  3', 'Rice     1.5']);
  });

  it('shows a dash for an empty value', () => {
    expect(formatTable([{ name: 'Milk', expiry: null }]).split('\n')[2]).toBe('Milk  -');
  });

  it('says so when there is nothing to show', () => {
    expect(formatTable([])).toBe('(nothing to show)');
  });
});
