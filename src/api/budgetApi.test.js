import { apiClient } from './apiClient';
import {
  getBudgetAccounts, getBudgetCategories, updateBudgetCategory, getBudgetRecords, createBudgetRecord, getBudgetSummary, getBudgetOverview,
  getShoppingLists, createShoppingList, createShoppingItem, updateShoppingItem, setShoppingItemPurchased, deleteShoppingItem,
} from './budgetApi';

jest.mock('./apiClient', () => ({
  apiClient: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() },
}));

const TIMEOUT = { timeout: 45000 };

beforeEach(() => jest.clearAllMocks());

describe('categories', () => {
  it('приймає і масив, і пагіновану відповідь { results }', async () => {
    apiClient.get.mockResolvedValueOnce({ data: [{ id: 1, monthly_limit: '10.50' }] });
    expect(await getBudgetCategories()).toEqual([{ id: 1, monthly_limit: 10.5 }]);

    apiClient.get.mockResolvedValueOnce({ data: { results: [{ id: 2, monthly_limit: null }] } });
    expect(await getBudgetCategories()).toEqual([{ id: 2, monthly_limit: 0 }]);
  });

  it('повертає порожній масив, якщо даних немає', async () => {
    apiClient.get.mockResolvedValueOnce({ data: {} });
    expect(await getBudgetCategories()).toEqual([]);
  });

  it('оновлення ліміту йде PATCH-ом і нормалізує число', async () => {
    apiClient.patch.mockResolvedValueOnce({ data: { id: 3, monthly_limit: '500.00' } });
    const res = await updateBudgetCategory(3, { monthly_limit: 500 });
    expect(apiClient.patch).toHaveBeenCalledWith('/budget/categories/3/', { monthly_limit: 500 }, TIMEOUT);
    expect(res.monthly_limit).toBe(500);
  });
});

describe('records', () => {
  it('передає параметри фільтра і перетворює суму на число', async () => {
    apiClient.get.mockResolvedValueOnce({ data: [{ id: 1, amount: '99.90' }] });
    const res = await getBudgetRecords({ month: '2026-11' });
    expect(apiClient.get).toHaveBeenCalledWith('/budget/records/', { params: { month: '2026-11' }, ...TIMEOUT });
    expect(res[0].amount).toBe(99.9);
  });

  it('createBudgetRecord відправляє лише потрібні поля й порожній опис за замовчуванням', async () => {
    apiClient.post.mockResolvedValueOnce({ data: { id: 5, amount: '10.00' } });
    await createBudgetRecord({ type: 'expense', amount: 10, category_id: 2, date: '2026-11-01', extra: 'x' });
    expect(apiClient.post).toHaveBeenCalledWith(
      '/budget/records/',
      { type: 'expense', amount: 10, category_id: 2, date: '2026-11-01', description: '' },
      TIMEOUT
    );
  });
});

describe('summary', () => {
  it('нормалізує всі суми, включно з розбивкою за категоріями', async () => {
    apiClient.get.mockResolvedValueOnce({
      data: { month: '2026-11', income: '100.00', expense: '40.50', balance: '59.50', by_category: [{ category_id: 1, total: '40.50', percent: 100 }] },
    });
    const s = await getBudgetSummary('2026-11');
    expect(apiClient.get).toHaveBeenCalledWith('/budget/summary/', { params: { month: '2026-11' }, ...TIMEOUT });
    expect([s.income, s.expense, s.balance, s.by_category[0].total]).toEqual([100, 40.5, 59.5, 40.5]);
  });

  it('не падає без by_category', async () => {
    apiClient.get.mockResolvedValueOnce({ data: { income: 0, expense: 0, balance: 0 } });
    expect((await getBudgetSummary('2026-11')).by_category).toEqual([]);
  });
});

describe('overview (початкове завантаження)', () => {
  const overview = {
    categories: [{ id: 1, name: 'Food', monthly_limit: '100.00' }],
    summary: { month: '2026-11', income: '10.00', expense: '4.50', balance: '5.50', by_category: [{ category_id: 1, total: '4.50', percent: 100 }] },
  };

  it('один запит повертає нормалізовані категорії та підсумок', async () => {
    apiClient.get.mockResolvedValueOnce({ data: overview });
    const result = await getBudgetOverview('2026-11');
    expect(apiClient.get).toHaveBeenCalledTimes(1);
    expect(apiClient.get).toHaveBeenCalledWith('/budget/overview/', { params: { month: '2026-11' }, ...TIMEOUT });
    expect(result.categories).toEqual([{ id: 1, name: 'Food', monthly_limit: 100 }]);
    expect([result.summary.income, result.summary.expense, result.summary.by_category[0].total]).toEqual([10, 4.5, 4.5]);
  });

  it('незавершений запит за той самий місяць використовується повторно (StrictMode)', async () => {
    apiClient.get.mockResolvedValue({ data: overview });
    const [first, second] = await Promise.all([getBudgetOverview('2026-11'), getBudgetOverview('2026-11')]);
    expect(apiClient.get).toHaveBeenCalledTimes(1);
    expect(second).toBe(first);
  });

  it('інший місяць або повторний виклик після завершення — новий запит', async () => {
    apiClient.get.mockResolvedValue({ data: overview });
    await Promise.all([getBudgetOverview('2026-11'), getBudgetOverview('2026-10')]);
    expect(apiClient.get).toHaveBeenCalledTimes(2);
    await getBudgetOverview('2026-11');
    expect(apiClient.get).toHaveBeenCalledTimes(3);
  });

  it.each([404, 405])('старий бекенд (%i): повертається до окремих запитів категорій і підсумку', async (code) => {
    apiClient.get.mockImplementation((url) => {
      if (url === '/budget/overview/') return Promise.reject({ response: { status: code } });
      if (url === '/budget/categories/') return Promise.resolve({ data: overview.categories });
      if (url === '/budget/accounts/') return Promise.reject({ response: { status: 404 } }); // старий бекенд без рахунків
      return Promise.resolve({ data: overview.summary });
    });
    const result = await getBudgetOverview('2026-11');
    expect(apiClient.get.mock.calls.map(([url]) => url).sort()).toEqual([
      '/budget/accounts/', '/budget/categories/', '/budget/overview/', '/budget/summary/',
    ]);
    expect(result.accounts).toEqual([]);
    expect(result.categories[0].monthly_limit).toBe(100);
    expect(result.summary.expense).toBe(4.5);
  });

  it.each([[401], [500], [undefined]])('помилка %s (або таймаут) не запускає додаткових запитів', async (code) => {
    apiClient.get.mockRejectedValue(code ? { response: { status: code } } : new Error('timeout'));
    await expect(getBudgetOverview('2026-11')).rejects.toBeTruthy();
    expect(apiClient.get).toHaveBeenCalledTimes(1);
  });

  it('після помилки запит не лишається в кеші', async () => {
    apiClient.get.mockRejectedValueOnce({ response: { status: 500 } });
    await expect(getBudgetOverview('2026-11')).rejects.toBeTruthy();
    apiClient.get.mockResolvedValueOnce({ data: overview });
    await expect(getBudgetOverview('2026-11')).resolves.toBeTruthy();
  });
});

describe('shopping', () => {
  it('getShoppingLists нормалізує позиції: кількість — число, unit за замовчуванням pcs', async () => {
    apiClient.get.mockResolvedValueOnce({ data: { results: [{ id: 1, items: [{ id: 5, quantity: '1.50', unit: 'kg' }, { id: 6, quantity: '2.00' }] }, { id: 2 }] } });
    const lists = await getShoppingLists();
    expect(lists[0].items).toEqual([{ id: 5, quantity: 1.5, unit: 'kg' }, { id: 6, quantity: 2, unit: 'pcs' }]);
    expect(lists[1].items).toEqual([]);
  });

  it('createShoppingList відправляє title', async () => {
    apiClient.post.mockResolvedValueOnce({ data: { id: 1, title: 'Market' } });
    const created = await createShoppingList('Market');
    expect(apiClient.post).toHaveBeenCalledWith('/budget/shopping-lists/', { title: 'Market' }, TIMEOUT);
    expect(created.items).toEqual([]);
  });

  it('createShoppingItem за замовчуванням: кількість 1 і одиниця pcs', async () => {
    apiClient.post.mockResolvedValue({ data: { id: 1, quantity: '1.00', unit: 'pcs' } });
    await createShoppingItem(7, { name: 'Tomato' });
    expect(apiClient.post).toHaveBeenLastCalledWith('/budget/shopping-items/', { list_id: 7, name: 'Tomato', quantity: 1, unit: 'pcs' }, TIMEOUT);
    const item = await createShoppingItem(7, { name: 'Flour', quantity: 1.5, unit: 'kg' });
    expect(apiClient.post).toHaveBeenLastCalledWith('/budget/shopping-items/', { list_id: 7, name: 'Flour', quantity: 1.5, unit: 'kg' }, TIMEOUT);
    expect(item.quantity).toBe(1);
  });

  it('updateShoppingItem редагує назву, кількість і одиницю', async () => {
    apiClient.patch.mockResolvedValueOnce({ data: { id: 9, name: 'Kefir', quantity: '2.00', unit: 'L' } });
    const item = await updateShoppingItem(9, { name: 'Kefir', quantity: 2, unit: 'L' });
    expect(apiClient.patch).toHaveBeenCalledWith('/budget/shopping-items/9/', { name: 'Kefir', quantity: 2, unit: 'L' }, TIMEOUT);
    expect(item).toMatchObject({ quantity: 2, unit: 'L' });
  });

  it('позначення купленим і видалення позиції', async () => {
    apiClient.patch.mockResolvedValueOnce({ data: { id: 9, is_purchased: true } });
    await setShoppingItemPurchased(9, true);
    expect(apiClient.patch).toHaveBeenCalledWith('/budget/shopping-items/9/', { is_purchased: true }, TIMEOUT);
    apiClient.delete.mockResolvedValueOnce({});
    await deleteShoppingItem(9);
    expect(apiClient.delete).toHaveBeenCalledWith('/budget/shopping-items/9/', TIMEOUT);
  });
});

describe('accounts', () => {
  it('getBudgetAccounts читає список рахунків', async () => {
    apiClient.get.mockResolvedValueOnce({ data: [{ id: 1, name: 'Main Card' }, { id: 2, name: 'Cash' }] });
    const res = await getBudgetAccounts();
    expect(apiClient.get).toHaveBeenCalledWith('/budget/accounts/', TIMEOUT);
    expect(res.map((a) => a.name)).toEqual(['Main Card', 'Cash']);
  });

  it('фільтр за рахунком іде параметром account_id, а «all» параметра не додає', async () => {
    apiClient.get.mockResolvedValue({ data: [] });
    await getBudgetRecords({ month: '2026-11', account_id: 3 });
    expect(apiClient.get).toHaveBeenLastCalledWith('/budget/records/', { params: { month: '2026-11', account_id: 3 }, ...TIMEOUT });

    apiClient.get.mockResolvedValue({ data: { income: 0, expense: 0, balance: 0 } });
    await getBudgetSummary('2026-11', 3);
    expect(apiClient.get).toHaveBeenLastCalledWith('/budget/summary/', { params: { month: '2026-11', account_id: 3 }, ...TIMEOUT });
    await getBudgetSummary('2026-11', 'all');
    expect(apiClient.get).toHaveBeenLastCalledWith('/budget/summary/', { params: { month: '2026-11' }, ...TIMEOUT });
  });

  it('overview повертає рахунки й передає account_id; запити різних рахунків не зливаються', async () => {
    apiClient.get.mockResolvedValue({
      data: { categories: [], accounts: [{ id: 1, name: 'Cash' }], summary: { income: 0, expense: 0, balance: 0 } },
    });
    const [all, cash] = await Promise.all([getBudgetOverview('2026-12'), getBudgetOverview('2026-12', 1)]);
    expect(apiClient.get).toHaveBeenCalledTimes(2);
    expect(apiClient.get).toHaveBeenCalledWith('/budget/overview/', { params: { month: '2026-12' }, ...TIMEOUT });
    expect(apiClient.get).toHaveBeenCalledWith('/budget/overview/', { params: { month: '2026-12', account_id: 1 }, ...TIMEOUT });
    expect(all.accounts[0].name).toBe('Cash');
    expect(cash.accounts).toHaveLength(1);
  });

  it('createBudgetRecord передає account_id, лише якщо він є', async () => {
    apiClient.post.mockResolvedValue({ data: { id: 1, amount: '1.00' } });
    await createBudgetRecord({ type: 'expense', amount: 1, category_id: 2, account_id: 5, date: '2026-11-01' });
    expect(apiClient.post.mock.calls[0][1]).toMatchObject({ account_id: 5 });
  });
});
