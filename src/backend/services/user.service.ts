import { Role, type Prisma } from '@prisma/client';
import { AuditAction, AuditEntity } from '../constants/auditActions';
import { ErrorCode } from '../constants/errorCodes';
import { BusinessRuleError, ConflictError, NotFoundError } from '../errors/AppError';
import {
  toUserResponse,
  type CreateUserDto,
  type ResetPasswordDto,
  type UpdateUserDto,
  type UserResponseDto,
} from '../dto/user.dto';
import type { IUserRepository, UserEntity } from '../repositories/user.repository';
import type { IPasswordHasher } from '../security/passwordHasher';
import type { AuditLogService } from './auditLog.service';

interface OwnerAction {
  ownerId: string;
  action: AuditAction;
  targetUserId: string;
  oldValue?: Prisma.InputJsonObject;
  newValue?: Prisma.InputJsonObject;
}

export class UserService {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly passwordHasher: IPasswordHasher,
    private readonly auditLogService: AuditLogService,
  ) {}

  async createUser(ownerId: string, newUser: CreateUserDto): Promise<UserResponseDto> {
    if (await this.userRepository.findByUsername(newUser.username)) {
      throw new ConflictError(`Username "${newUser.username}" is already taken`);
    }

    const createdUser = await this.userRepository.create({
      name: newUser.name,
      username: newUser.username,
      passwordHash: await this.passwordHasher.hash(newUser.temporaryPassword),
      role: newUser.role,
    });
    await this.recordOwnerAction({
      ownerId,
      action: AuditAction.USER_CREATED,
      targetUserId: createdUser.id,
      newValue: { username: createdUser.username, name: createdUser.name, role: createdUser.role },
    });
    return toUserResponse(createdUser);
  }

  async listUsers(): Promise<UserResponseDto[]> {
    const users = await this.userRepository.findAll();
    return users.map(toUserResponse);
  }

  async updateUser(ownerId: string, userId: string, changes: UpdateUserDto): Promise<UserResponseDto> {
    const existingUser = await this.findManageableUserOrFail(userId);

    const updatedUser = await this.userRepository.updateProfile(userId, changes);
    await this.recordOwnerAction({
      ownerId,
      action: AuditAction.USER_UPDATED,
      targetUserId: userId,
      oldValue: { name: existingUser.name, role: existingUser.role },
      newValue: { name: updatedUser.name, role: updatedUser.role },
    });
    return toUserResponse(updatedUser);
  }

  async deactivateUser(ownerId: string, userId: string): Promise<UserResponseDto> {
    const user = await this.findManageableUserOrFail(userId);
    if (!user.isActive) {
      throw new BusinessRuleError(ErrorCode.USER_ALREADY_INACTIVE, 'This account is already deactivated');
    }

    const deactivatedUser = await this.userRepository.deactivate(userId);
    await this.recordOwnerAction({
      ownerId,
      action: AuditAction.USER_DEACTIVATED,
      targetUserId: userId,
      oldValue: { isActive: true },
      newValue: { isActive: false },
    });
    return toUserResponse(deactivatedUser);
  }

  // Also clears any login lock: the owner resetting a password is how a locked
  // employee gets back in before the lock expires.
  async resetUserPassword(
    ownerId: string,
    userId: string,
    reset: ResetPasswordDto,
  ): Promise<UserResponseDto> {
    await this.findManageableUserOrFail(userId);

    const passwordHash = await this.passwordHasher.hash(reset.temporaryPassword);
    const updatedUser = await this.userRepository.updatePassword(userId, {
      passwordHash,
      mustChangePassword: true,
    });
    await this.recordOwnerAction({ ownerId, action: AuditAction.PASSWORD_RESET, targetUserId: userId });
    return toUserResponse(updatedUser);
  }

  // Owner accounts are off-limits through the API, which also stops the owner
  // from locking themselves out by deactivating or demoting their own account.
  private async findManageableUserOrFail(userId: string): Promise<UserEntity> {
    const user = await this.userRepository.findById(userId);
    if (!user) throw new NotFoundError('User not found');
    if (user.role === Role.OWNER) {
      throw new BusinessRuleError(
        ErrorCode.OWNER_ACCOUNT_NOT_MANAGEABLE,
        'Owner accounts cannot be changed here',
      );
    }
    return user;
  }

  private recordOwnerAction(ownerAction: OwnerAction): Promise<void> {
    return this.auditLogService.record({
      userId: ownerAction.ownerId,
      action: ownerAction.action,
      entity: AuditEntity.USER,
      entityId: ownerAction.targetUserId,
      oldValue: ownerAction.oldValue,
      newValue: ownerAction.newValue,
    });
  }
}
