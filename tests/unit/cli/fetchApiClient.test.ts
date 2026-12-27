import { ApiError, SERVER_UNREACHABLE } from '../../../src/cli/api/apiClient';
import { FetchApiClient } from '../../../src/cli/api/fetchApiClient';

const API_URL = 'http://shop.test/api';

function respondWith(status: number, body?: object) {
  const calls: { url: string; request: RequestInit }[] = [];
  const fakeFetch = async (url: string | URL | Request, request: RequestInit = {}) => {
    calls.push({ url: String(url), request });
    return new Response(body === undefined ? null : JSON.stringify(body), { status });
  };
  return { client: new FetchApiClient(API_URL, fakeFetch as typeof fetch), calls };
}

describe('FetchApiClient', () => {
  it('sends the token and leaves out empty query values', async () => {
    const { client, calls } = respondWith(200, []);
    client.useToken('abc');

    await client.get('/products', { search: 'milk', status: undefined, category: '' });

    expect(calls[0]?.url).toBe(`${API_URL}/products?search=milk`);
    expect(calls[0]?.request.headers).toMatchObject({ Authorization: 'Bearer abc' });
  });

  it("turns the server's error body into an ApiError", async () => {
    const { client } = respondWith(422, {
      error: { code: 'INSUFFICIENT_STOCK', message: 'Only 5 available', details: { availableQuantity: 5 } },
    });

    await expect(client.post('/sales', {})).rejects.toEqual(
      new ApiError(422, 'INSUFFICIENT_STOCK', 'Only 5 available', { availableQuantity: 5 }),
    );
  });

  it('tells the user to start the server when it cannot be reached', async () => {
    const failingFetch = async () => {
      throw new TypeError('fetch failed');
    };
    const client = new FetchApiClient(API_URL, failingFetch as typeof fetch);

    await expect(client.get('/stock')).rejects.toMatchObject({
      code: SERVER_UNREACHABLE,
      message: expect.stringContaining('npm run dev'),
    });
  });

  it('accepts an answer without a body', async () => {
    const { client } = respondWith(204);

    await expect(client.post('/auth/logout')).resolves.toBeUndefined();
  });

  it('stops sending the token after logout', async () => {
    const { client, calls } = respondWith(200, []);
    client.useToken('abc');

    client.forgetToken();
    await client.get('/stock');

    expect(calls[0]?.request.headers).not.toHaveProperty('Authorization');
  });
});
