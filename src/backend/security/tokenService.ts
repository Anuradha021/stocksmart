import jwt, { type SignOptions } from 'jsonwebtoken';
import { Role } from '@prisma/client';
import { UnauthorizedError } from '../errors/AppError';

export interface TokenClaims {
  userId: string;
  role: Role;
  tokenVersion: number;
}

export interface ITokenService {
  issue(claims: TokenClaims): string;
  /** Throws UnauthorizedError when the token is invalid, expired or tampered with. */
  verify(token: string): TokenClaims;
}

interface JwtPayload {
  sub: string;
  role: Role;
  tokenVersion: number;
}

export class JwtTokenService implements ITokenService {
  constructor(
    private readonly secret: string,
    private readonly expiresIn: string,
  ) {}

  issue(claims: TokenClaims): string {
    const payload: JwtPayload = { sub: claims.userId, role: claims.role, tokenVersion: claims.tokenVersion };
    return jwt.sign(payload, this.secret, { expiresIn: this.expiresIn as SignOptions['expiresIn'] });
  }

  verify(token: string): TokenClaims {
    try {
      const payload = jwt.verify(token, this.secret) as JwtPayload;
      return { userId: payload.sub, role: payload.role, tokenVersion: payload.tokenVersion };
    } catch {
      throw new UnauthorizedError('Session is invalid or has expired, please log in again');
    }
  }
}
