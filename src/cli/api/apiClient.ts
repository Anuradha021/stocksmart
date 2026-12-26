// The console client talks to the server only through this interface, so screens never deal
// with fetch, URLs or HTTP status codes, and tests can pass in a fake.
export type QueryValues = Record<string, string | number | undefined>;

export interface IApiClient {
  get<Result>(path: string, query?: QueryValues): Promise<Result>;
  post<Result>(path: string, body?: object): Promise<Result>;
  put<Result>(path: string, body: object): Promise<Result>;
  patch<Result>(path: string, body?: object): Promise<Result>;
  useToken(token: string): void;
  forgetToken(): void;
}

// The error the server sent, in the same shape as its { error: { code, message, details } } body.
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  isSessionExpired(): boolean {
    return this.status === UNAUTHORIZED_STATUS;
  }
}

export const SERVER_UNREACHABLE = 'SERVER_UNREACHABLE';
const UNAUTHORIZED_STATUS = 401;
