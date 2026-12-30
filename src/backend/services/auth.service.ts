import type { Role } from '@prisma/client';
import { AuditAction, AuditEntity } from '../constants/auditActions';
import { ErrorCode } from '../constants/errorCodes';
import { SettingKey } from '../constants/settings';
import { BusinessRuleError, NotFoundError, UnauthorizedError } from '../errors/AppError';
import type { ChangePasswordDto, LoginDto, LoginResponseDto, TokenResponseDto } from '../dto/auth.dto';
import { toUserResponse, type UserResponseDto } from '../dto/user.dto';
import type { IUserRepository, UserEntity } from '../repositories/user.repository';
import type { IPasswordHasher } from '../security/passwordHasher';
import type { ITokenService } from '../security/tokenService';
import { addMinutes, type IClock } from '../utils/clock';
import type { AuditLogService } from './auditLog.service';
import type { SettingService } from './setting.service';

export interface AuthenticatedUser {
  id: string;
  role: Role;
  mustChangePassword: boolean;
}

export interface AuthServiceDependencies {
  userRepository: IUserRepository;
  passwordHasher: IPasswordHasher;
  tokenService: ITokenService;
  auditLogService: AuditLogService;
  settingService: SettingService;
  clock: IClock;
}

// One message and status (401) for "no such user", "wrong password", "deactivated" and "locked",
// so the response never reveals which usernames exist or which accounts are locked.
const INVALID_CREDENTIALS_MESSAGE = 'Invalid username or password';
const SESSION_INVALID_MESSAGE = 'Session is invalid or has expired, please log in again';

export class AuthService {
  constructor(private readonly dependencies: AuthServiceDependencies) {}

  async login(credentials: LoginDto): Promise<LoginResponseDto> {
    const user = await this.dependencies.userRepository.findByUsername(credentials.username);
    if (!user || !user.isActive) {
      // Spend the same bcrypt time as a real login, so timing cannot reveal that the user is missing.
      await this.dependencies.passwordHasher.matchesDummy(credentials.password);
      await this.recordFailedLogin(credentials.username, user);
      throw new UnauthorizedError(INVALID_CREDENTIALS_MESSAGE);
    }

    await this.ensureNotLocked(user, credentials.username);
    if (!(await this.dependencies.passwordHasher.matches(credentials.password, user.passwordHash))) {
      await this.recordFailedLogin(credentials.username, user);
      await this.countWrongPassword(user);
      throw new UnauthorizedError(INVALID_CREDENTIALS_MESSAGE);
    }

    const loggedInUser = await this.clearFailedLoginsIfAny(user);
    await this.recordOwnAction(loggedInUser.id, AuditAction.LOGIN_SUCCESS);
    return {
      token: this.issueToken(loggedInUser),
      mustChangePassword: loggedInUser.mustChangePassword,
      user: toUserResponse(loggedInUser),
    };
  }

  async logout(userId: string): Promise<void> {
    await this.dependencies.userRepository.invalidateTokens(userId);
    await this.recordOwnAction(userId, AuditAction.LOGOUT);
  }

  async changePassword(userId: string, change: ChangePasswordDto): Promise<TokenResponseDto> {
    const user = await this.findUserOrFail(userId);
    await this.ensureCurrentPasswordMatches(user, change.currentPassword);
    if (change.newPassword === change.currentPassword) {
      throw new BusinessRuleError(
        ErrorCode.SAME_PASSWORD,
        'New password must differ from the current password',
      );
    }

    const passwordHash = await this.dependencies.passwordHasher.hash(change.newPassword);
    const updatedUser = await this.dependencies.userRepository.updatePassword(userId, {
      passwordHash,
      mustChangePassword: false,
    });
    await this.recordOwnAction(userId, AuditAction.PASSWORD_CHANGED);
    // The change invalidated the old token, so hand back a fresh one to keep the user logged in.
    return { token: this.issueToken(updatedUser) };
  }

  async getCurrentUser(userId: string): Promise<UserResponseDto> {
    return toUserResponse(await this.findUserOrFail(userId));
  }

  // Reloads the user on every request (doc rule 15), so deactivation, logout and
  // role changes take effect immediately instead of when the token expires.
  async authenticateToken(token: string): Promise<AuthenticatedUser> {
    const claims = this.dependencies.tokenService.verify(token);
    const user = await this.dependencies.userRepository.findById(claims.userId);

    if (!user || !user.isActive || user.tokenVersion !== claims.tokenVersion) {
      throw new UnauthorizedError(SESSION_INVALID_MESSAGE);
    }
    return { id: user.id, role: user.role, mustChangePassword: user.mustChangePassword };
  }

  // A locked account answers with the same 401 as any other failure, so its lock state stays hidden.
  private async ensureNotLocked(user: UserEntity, attemptedUsername: string): Promise<void> {
    if (user.lockedUntil && user.lockedUntil > this.dependencies.clock.now()) {
      await this.recordFailedLogin(attemptedUsername, user);
      throw new UnauthorizedError(INVALID_CREDENTIALS_MESSAGE);
    }
  }

  private async countWrongPassword(user: UserEntity): Promise<void> {
    const { userRepository, settingService, clock } = this.dependencies;
    const updatedUser = await userRepository.incrementFailedLoginAttempts(user.id);
    const maxAttempts = await settingService.getNumber(SettingKey.MAX_FAILED_LOGIN_ATTEMPTS);
    if (updatedUser.failedLoginAttempts < maxAttempts) return;

    const lockMinutes = await settingService.getNumber(SettingKey.ACCOUNT_LOCK_MINUTES);
    const lockedUntil = addMinutes(clock.now(), lockMinutes);
    await userRepository.lockUntil(user.id, lockedUntil);
    await this.recordOwnAction(user.id, AuditAction.ACCOUNT_LOCKED);
    // The account is now locked, but the caller only ever sees the generic 401.
    throw new UnauthorizedError(INVALID_CREDENTIALS_MESSAGE);
  }

  private async clearFailedLoginsIfAny(user: UserEntity): Promise<UserEntity> {
    const hasLoginHistoryToClear = user.failedLoginAttempts > 0 || user.lockedUntil !== null;
    return hasLoginHistoryToClear ? this.dependencies.userRepository.clearFailedLogins(user.id) : user;
  }

  private issueToken(user: UserEntity): string {
    return this.dependencies.tokenService.issue({
      userId: user.id,
      role: user.role,
      tokenVersion: user.tokenVersion,
    });
  }

  private async findUserOrFail(userId: string): Promise<UserEntity> {
    const user = await this.dependencies.userRepository.findById(userId);
    if (!user) throw new NotFoundError('User not found');
    return user;
  }

  private async ensureCurrentPasswordMatches(user: UserEntity, currentPassword: string): Promise<void> {
    if (!(await this.dependencies.passwordHasher.matches(currentPassword, user.passwordHash))) {
      throw new UnauthorizedError('Current password is incorrect');
    }
  }

  private recordOwnAction(userId: string, action: AuditAction): Promise<void> {
    return this.dependencies.auditLogService.record({
      userId,
      action,
      entity: AuditEntity.USER,
      entityId: userId,
    });
  }

  private recordFailedLogin(attemptedUsername: string, user: UserEntity | null): Promise<void> {
    return this.dependencies.auditLogService.record({
      userId: user?.id ?? null,
      action: AuditAction.LOGIN_FAILED,
      entity: AuditEntity.USER,
      entityId: user?.id,
      details: { attemptedUsername },
    });
  }
}
