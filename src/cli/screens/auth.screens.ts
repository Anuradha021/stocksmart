import type { LoginResponseDto, TokenResponseDto } from '../../backend/dto/auth.dto';
import type { UserResponseDto } from '../../backend/dto/user.dto';
import type { IApiClient } from '../api/apiClient';
import type { IOutput } from '../ui/output';
import type { IPrompter } from '../ui/prompter';

export interface LoginTools {
  api: IApiClient;
  prompter: IPrompter;
  output: IOutput;
}

// Asks for a username and password until the login works. Throws GoBack when the user types "b".
export async function logIn({ api, prompter, output }: LoginTools): Promise<UserResponseDto> {
  output.title('StockSmart login');
  const username = await prompter.askText('Username');
  const password = await prompter.askPassword('Password');
  const { token, mustChangePassword, user } = await api.post<LoginResponseDto>('/auth/login', {
    username,
    password,
  });
  api.useToken(token);
  if (mustChangePassword) await changeFirstPassword({ api, prompter, output }, password);
  output.success(`Welcome, ${user.name} (${user.role})`);
  return user;
}

// The doc requires a new password before anything else on the first login.
async function changeFirstPassword(
  { api, prompter, output }: LoginTools,
  currentPassword: string,
): Promise<void> {
  output.info(
    'This is your first login. Please choose a new password (at least 8 characters, letters and numbers).',
  );
  const newPassword = await prompter.askPassword('New password');
  const { token } = await api.put<TokenResponseDto>('/auth/change-password', {
    currentPassword,
    newPassword,
  });
  api.useToken(token);
  output.success('Password changed');
}
