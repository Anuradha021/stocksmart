import type { UserResponseDto } from '../backend/dto/user.dto';
import { ApiError } from './api/apiClient';
import { getMenuFor } from './menus/roleMenus';
import { runMenu } from './menus/menu';
import { logIn, type LoginTools } from './screens/auth.screens';
import { GoBack } from './ui/prompter';

const LOGOUT_LABEL = '[L] Logout';

// Login → role menu → logout, again and again, until the user types "b" at the login screen.
export class CliApp {
  constructor(private readonly tools: LoginTools) {}

  async run(): Promise<void> {
    for (;;) {
      const user = await this.logInOrExit();
      if (!user) return;
      await this.runSession({ ...this.tools, user });
    }
  }

  private async logInOrExit(): Promise<UserResponseDto | null> {
    try {
      return await logIn(this.tools);
    } catch (error) {
      if (error instanceof GoBack) return null;
      if (error instanceof ApiError) {
        this.tools.output.error(error.message);
        return this.logInOrExit();
      }
      throw error;
    }
  }

  private async runSession(context: Parameters<typeof runMenu>[0]): Promise<void> {
    try {
      await runMenu(context, `Main menu (${context.user.role})`, getMenuFor(context.user.role), LOGOUT_LABEL);
      await context.api.post('/auth/logout');
      context.output.success('Logged out');
    } catch (error) {
      if (!(error instanceof ApiError && error.isSessionExpired())) throw error;
      context.output.error(`${error.message}. Please log in again.`);
    } finally {
      context.api.forgetToken();
    }
  }
}
