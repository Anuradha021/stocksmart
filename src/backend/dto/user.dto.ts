import { z } from 'zod';
import type { Role } from '@prisma/client';
import { MANAGEABLE_ROLES } from '../constants/roles';
import type { UserEntity } from '../repositories/user.repository';
import { passwordSchema } from './common.dto';

const USERNAME_MIN_LENGTH = 3;
const USERNAME_MAX_LENGTH = 30;
const NAME_MAX_LENGTH = 100;

const nameSchema = z.string().trim().min(1, 'Name is required').max(NAME_MAX_LENGTH);
const manageableRoleSchema = z.enum(MANAGEABLE_ROLES, {
  message: `Role must be one of: ${MANAGEABLE_ROLES.join(', ')}`,
});

export const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(USERNAME_MIN_LENGTH, `Username must be at least ${USERNAME_MIN_LENGTH} characters`)
    .max(USERNAME_MAX_LENGTH, `Username must be at most ${USERNAME_MAX_LENGTH} characters`)
    .regex(/^[a-z0-9._]+$/, 'Username may contain only letters, numbers, dots and underscores'),
  name: nameSchema,
  role: manageableRoleSchema,
  temporaryPassword: passwordSchema,
});

export const updateUserSchema = z
  .object({ name: nameSchema.optional(), role: manageableRoleSchema.optional() })
  .refine((changes) => changes.name !== undefined || changes.role !== undefined, {
    message: 'Provide at least one of: name, role',
  });

export const resetPasswordSchema = z.object({
  temporaryPassword: passwordSchema,
});

export type CreateUserDto = z.infer<typeof createUserSchema>;
export type UpdateUserDto = z.infer<typeof updateUserSchema>;
export type ResetPasswordDto = z.infer<typeof resetPasswordSchema>;

export interface UserResponseDto {
  id: string;
  name: string;
  username: string;
  role: Role;
  isActive: boolean;
  mustChangePassword: boolean;
  lockedUntil: string | null;
  createdAt: string;
}

// The single place that decides which user fields leave the server:
// passwordHash, tokenVersion and the failed-attempt counter are never sent.
export function toUserResponse(user: UserEntity): UserResponseDto {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    role: user.role,
    isActive: user.isActive,
    mustChangePassword: user.mustChangePassword,
    lockedUntil: user.lockedUntil?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
  };
}
