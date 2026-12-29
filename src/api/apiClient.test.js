import { apiClient } from './apiClient';
import { getBudgetOverview } from './budgetApi';

jest.mock('../lib/supabase', () => ({ supabase: { auth: { getSession: jest.fn() } } }));
jest.mock('../auth/authStorage', () => ({
  AUTH_STORAGE_KEY: 'test-auth',
  readStoredAuth: () => ({ access_token: 'test-token' }),
}));

const originalAdapter = apiClient.defaults.adapter;
afterEach(() => { apiClient.defaults.adapter = originalAdapter; });

it.each([400, 404, 405, 429, 500])('preserves HTTP status %i after normalizing an API error', async (status) => {
  apiClient.defaults.adapter = (config) => Promise.reject({
    config, response: { status, data: { detail: 'Request rejected' } },
  });
  await expect(apiClient.get('/test/')).rejects.toMatchObject({ status, message: 'Request rejected' });
});

it.each([404, 405])('Budget fallback works through the real interceptor for status %i', async (status) => {
  const adapter = jest.fn((config) => {
    if (config.url === '/budget/overview/') {
      return Promise.reject({ config, response: { status, data: {} } });
    }
    const data = config.url === '/budget/summary/'
      ? { income: '12', expense: '2', balance: '10', by_category: [] }
      : [];
    return Promise.resolve({ config, status: 200, data });
  });
  apiClient.defaults.adapter = adapter;
  const result = await getBudgetOverview('2026-12');
  expect(result.summary.balance).toBe(10);
  expect(adapter.mock.calls.map(([config]) => config.url).sort()).toEqual([
    '/budget/categories/', '/budget/overview/', '/budget/summary/',
  ]);
});
