import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ApiError, apiRequest, getStoredToken, setStoredToken } from './apiClient';

describe('apiClient', () => {
  beforeEach(() => {
    const store: Record<string, string> = {};
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => (k in store ? store[k] : null),
      setItem: (k: string, v: string) => {
        store[k] = v;
      },
      removeItem: (k: string) => {
        delete store[k];
      },
    });
  });

  it('stores and clears JWT tokens in localStorage', () => {
    expect(getStoredToken()).toBeNull();
    setStoredToken('jwt-sample-token');
    expect(getStoredToken()).toBe('jwt-sample-token');
    setStoredToken(null);
    expect(getStoredToken()).toBeNull();
  });

  it('attaches Authorization header and throws ApiError on HTTP errors', async () => {
    setStoredToken('my-token');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ detail: 'Not authorized to access this document' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiRequest('/documents/123')).rejects.toEqual(
      new ApiError(403, 'Not authorized to access this document')
    );

    const [, init] = fetchMock.mock.calls[0];
    expect((init.headers as Headers).get('Authorization')).toBe('Bearer my-token');
  });
});
