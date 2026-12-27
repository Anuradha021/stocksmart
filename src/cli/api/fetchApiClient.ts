import { ApiError, SERVER_UNREACHABLE, type IApiClient, type QueryValues } from './apiClient';

const NO_CONTENT_STATUS = 204;

interface ErrorBody {
  error?: { code?: string; message?: string; details?: unknown };
}

export class FetchApiClient implements IApiClient {
  private token: string | null = null;

  constructor(
    private readonly apiBaseUrl: string,
    private readonly fetchFunction: typeof fetch = fetch,
  ) {}

  get<Result>(path: string, query: QueryValues = {}): Promise<Result> {
    return this.send<Result>('GET', path + toQueryString(query));
  }

  post<Result>(path: string, body: object = {}): Promise<Result> {
    return this.send<Result>('POST', path, body);
  }

  put<Result>(path: string, body: object): Promise<Result> {
    return this.send<Result>('PUT', path, body);
  }

  patch<Result>(path: string, body: object = {}): Promise<Result> {
    return this.send<Result>('PATCH', path, body);
  }

  useToken(token: string): void {
    this.token = token;
  }

  forgetToken(): void {
    this.token = null;
  }

  private async send<Result>(method: string, path: string, body?: object): Promise<Result> {
    const response = await this.fetchOrExplain(this.apiBaseUrl + path, {
      method,
      headers: this.buildHeaders(),
      body: body && JSON.stringify(body),
    });
    if (response.status === NO_CONTENT_STATUS) return undefined as Result;
    const responseBody: unknown = await response.json();
    if (!response.ok) throw toApiError(response.status, responseBody as ErrorBody);
    return responseBody as Result;
  }

  private buildHeaders(): Record<string, string> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    return headers;
  }

  // fetch only says "fetch failed" when the server is not running; this says what to do instead.
  private async fetchOrExplain(url: string, request: RequestInit): Promise<Response> {
    try {
      return await this.fetchFunction(url, request);
    } catch {
      throw new ApiError(
        0,
        SERVER_UNREACHABLE,
        `Cannot reach the StockSmart server at ${this.apiBaseUrl}. Start it with "npm run dev".`,
      );
    }
  }
}

function toQueryString(query: QueryValues): string {
  const filledIn = Object.entries(query).filter(([, value]) => value !== undefined && value !== '');
  if (filledIn.length === 0) return '';
  return (
    '?' +
    new URLSearchParams(filledIn.map(([key, value]): [string, string] => [key, String(value)])).toString()
  );
}

function toApiError(status: number, body: ErrorBody): ApiError {
  const {
    code = 'UNKNOWN_ERROR',
    message = `The server answered with status ${status}`,
    details,
  } = body.error ?? {};
  return new ApiError(status, code, message, details);
}
