import type { AuditLogPageResponseDto } from '../../backend/dto/auditLog.dto';
import type { SettingsResponseDto } from '../../backend/dto/setting.dto';
import type { UserResponseDto } from '../../backend/dto/user.dto';
import type { MenuItem } from '../menus/menu';
import { formatDateTime } from '../ui/format';
import type { ScreenContext } from './screenContext';

const MANAGEABLE_ROLES = ['MANAGER', 'STAFF', 'AUDITOR'] as const;
const AUDIT_ENTITIES = [
  'USER',
  'CATEGORY',
  'PRODUCT',
  'SUPPLIER',
  'SETTING',
  'PURCHASE',
  'PURCHASE_RETURN',
  'STOCK_BATCH',
  'SALE',
  'SALE_RETURN',
];

export const listUsers: MenuItem = {
  label: 'List users',
  async run({ api, output }) {
    const users = await api.get<UserResponseDto[]>('/users');
    output.table(
      users.map((user) => ({
        username: user.username,
        name: user.name,
        role: user.role,
        active: user.isActive ? 'yes' : 'no',
        'locked until': user.lockedUntil && formatDateTime(user.lockedUntil),
      })),
    );
  },
};

export const createUser: MenuItem = {
  label: 'Create user',
  async run({ api, prompter, output }) {
    const user = await api.post<UserResponseDto>('/users', {
      username: await prompter.askText('Username'),
      name: await prompter.askText('Full name'),
      role: await prompter.choose(
        'Role',
        MANAGEABLE_ROLES.map((role) => ({ label: role, value: role })),
      ),
      temporaryPassword: await prompter.askPassword('Temporary password (they must change it)'),
    });
    output.success(`Created ${user.role} account "${user.username}"`);
  },
};

export const changeUserRole: MenuItem = {
  label: 'Change role',
  async run(context) {
    const user = await pickUser(context);
    const role = await context.prompter.choose(
      'New role',
      MANAGEABLE_ROLES.map((value) => ({ label: value, value })),
    );
    await context.api.put(`/users/${user.id}`, { role });
    context.output.success(`${user.username} is now ${role}`);
  },
};

export const deactivateUser: MenuItem = {
  label: 'Deactivate user',
  async run(context) {
    const user = await pickUser(context);
    if (!(await context.prompter.confirm(`Deactivate ${user.username}? They are logged out at once.`)))
      return;
    await context.api.patch(`/users/${user.id}/deactivate`);
    context.output.success(`${user.username} deactivated`);
  },
};

export const resetPassword: MenuItem = {
  label: 'Reset password',
  async run(context) {
    const user = await pickUser(context);
    const temporaryPassword = await context.prompter.askPassword('New temporary password');
    await context.api.post(`/users/${user.id}/reset-password`, { temporaryPassword });
    context.output.success(`${user.username} must change this password at next login`);
  },
};

export const viewSettings: MenuItem = {
  label: 'View settings',
  async run({ api, output }) {
    const settings = await api.get<SettingsResponseDto>('/settings');
    output.table(Object.entries(settings).map(([setting, value]) => ({ setting, value })));
  },
};

export const changeSetting: MenuItem = {
  label: 'Change a setting',
  async run({ api, prompter, output }) {
    const settings = await api.get<SettingsResponseDto>('/settings');
    const setting = await prompter.choose(
      'Which setting?',
      Object.entries(settings).map(([key, value]) => ({ label: `${key} (now ${value})`, value: key })),
    );
    await api.put('/settings', { [setting]: await prompter.askNumber('New value') });
    output.success(`${setting} saved`);
  },
};

export const searchAuditLogs: MenuItem = {
  label: 'Audit logs',
  async run({ api, prompter, output }) {
    const entity = await prompter.choose('Show changes to', [
      { label: 'Everything', value: undefined },
      ...AUDIT_ENTITIES.map((value) => ({ label: value, value })),
    ]);
    const page = await api.get<AuditLogPageResponseDto>('/audit-logs', {
      entity,
      from: await prompter.askOptionalText('From date YYYY-MM-DD (optional)'),
      to: await prompter.askOptionalText('To date YYYY-MM-DD (optional)'),
    });
    output.info(`${page.totalEntries} entries, newest first (showing up to ${page.pageSize})`);
    output.table(
      page.entries.map((entry) => ({
        when: formatDateTime(entry.createdAt),
        user: entry.user?.username ?? null,
        action: entry.action,
        old: entry.oldValue === null ? null : JSON.stringify(entry.oldValue),
        new: entry.newValue === null ? null : JSON.stringify(entry.newValue),
      })),
    );
  },
};

async function pickUser({ api, prompter }: ScreenContext): Promise<UserResponseDto> {
  const users = await api.get<UserResponseDto[]>('/users');
  return prompter.choose(
    'Choose a user',
    users
      .filter(({ role }) => role !== 'OWNER')
      .map((user) => ({ label: `${user.username} (${user.role})`, value: user })),
  );
}
