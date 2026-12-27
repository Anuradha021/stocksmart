import type { UserResponseDto } from '../../backend/dto/user.dto';
import type { IApiClient } from '../api/apiClient';
import type { IOutput } from '../ui/output';
import type { IPrompter } from '../ui/prompter';

// What every screen needs: the server, the keyboard, the screen, and who is logged in.
export interface ScreenContext {
  api: IApiClient;
  prompter: IPrompter;
  output: IOutput;
  user: UserResponseDto;
}
