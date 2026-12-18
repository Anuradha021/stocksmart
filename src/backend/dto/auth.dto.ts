import { z } from 'zod';
import { passwordSchema } from './common.dto';
import type { UserResponseDto } from './user.dto';

export const loginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: passwordSchema,
});

export type LoginDto = z.infer<typeof loginSchema>;
export type ChangePasswordDto = z.infer<typeof changePasswordSchema>;

export interface LoginResponseDto {
  token: string;
  mustChangePassword: boolean;
  user: UserResponseDto;
}

export interface TokenResponseDto {
  token: string;
}
