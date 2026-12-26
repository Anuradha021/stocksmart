import { Role } from '@prisma/client';
import { getMenuFor } from '../../../src/cli/menus/roleMenus';

function labelsFor(role: Role): string[] {
  return getMenuFor(role).map(({ label }) => label);
}

describe('getMenuFor', () => {
  it("gives Staff the doc's Staff menu", () => {
    expect(labelsFor(Role.STAFF)).toEqual([
      'Dashboard',
      'New Sale',
      'Process Return',
      'View Stock',
      'My Sales History',
    ]);
  });

  it('gives an Auditor only read-only screens', () => {
    expect(labelsFor(Role.AUDITOR)).toEqual(['Dashboard', 'Audit logs', 'Stock Adjustment History']);
  });

  it('gives only the Owner user management and settings', () => {
    const ownerOnly = ['Manage Users', 'Settings and Audit Logs'];

    expect(labelsFor(Role.OWNER)).toEqual(expect.arrayContaining(ownerOnly));
    expect(labelsFor(Role.MANAGER)).not.toEqual(expect.arrayContaining([ownerOnly[0]]));
  });
});
