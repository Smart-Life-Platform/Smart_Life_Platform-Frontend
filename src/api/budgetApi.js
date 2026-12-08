import { apiClient } from './apiClient';
import { accountParams } from '../components/budget/accounts';

const SLOW = { timeout: 45000 };

const list = (data) => (Array.isArray(data) ? data : data?.results || []);

const normalizeAccount = (a) => ({ ...a, id: a.id, name: a.name });
const normalizeCategory = (c) => ({ ...c, monthly_limit: Number(c.monthly_limit || 0) });
const normalizeItem = (i) => ({ ...i, quantity: Number(i.quantity ?? 1), unit: i.unit || 'pcs' });
const normalizeShoppingList = (l) => ({ ...l, items: (l.items || []).map(normalizeItem) });
const normalizeRecord = (r) => ({ ...r, amount: Number(r.amount) });
const normalizeSummary = (s) => ({
  ...s,
  income: Number(s.income),
  expense: Number(s.expense),
  balance: Number(s.balance),
  by_category: (s.by_category || []).map((x) => ({ ...x, total: Number(x.total) })),
});

export const getBudgetAccounts = () =>
  apiClient.get('/budget/accounts/', SLOW).then((r) => list(r.data).map(normalizeAccount));

export const getBudgetCategories = () =>
  apiClient.get('/budget/categories/', SLOW).then((r) => list(r.data).map(normalizeCategory));
export const createBudgetCategory = (payload) =>
  apiClient.post('/budget/categories/', payload, SLOW).then((r) => normalizeCategory(r.data));
export const updateBudgetCategory = (id, payload) =>
  apiClient.patch(`/budget/categories/${id}/`, payload, SLOW).then((r) => normalizeCategory(r.data));
export const deleteBudgetCategory = (id) => apiClient.delete(`/budget/categories/${id}/`, SLOW);

export const getBudgetRecords = (params = {}) =>
  apiClient.get('/budget/records/', { params, ...SLOW }).then((r) => list(r.data).map(normalizeRecord));
export const createBudgetRecord = ({ type, amount, category_id, account_id, date, description }) =>
  apiClient
    .post('/budget/records/', {
      type, amount, category_id, ...(account_id ? { account_id } : {}), date, description: description || '',
    }, SLOW)
    .then((r) => normalizeRecord(r.data));
export const updateBudgetRecord = (id, payload) =>
  apiClient.patch(`/budget/records/${id}/`, payload, SLOW).then((r) => normalizeRecord(r.data));
export const deleteBudgetRecord = (id) => apiClient.delete(`/budget/records/${id}/`, SLOW);

export const getBudgetSummary = (month, accountId) =>
  apiClient.get('/budget/summary/', { params: { month, ...accountParams(accountId) }, ...SLOW }).then((r) => normalizeSummary(r.data));

const loadOverview = (month, accountId) =>
  apiClient.get('/budget/overview/', { params: { month, ...accountParams(accountId) }, ...SLOW }).then((r) => ({
    categories: list(r.data?.categories).map(normalizeCategory),
    accounts: list(r.data?.accounts).map(normalizeAccount),
    summary: normalizeSummary(r.data?.summary || {}),
  }));

const isMissingEndpoint = (e) => [404, 405].includes(e?.response?.status ?? e?.status);

const pendingOverview = new Map();

export const getBudgetOverview = (month, accountId) => {
  const key = `${month}|${accountId || 'all'}`;
  if (pendingOverview.has(key)) return pendingOverview.get(key);
  const request = loadOverview(month, accountId)
    .catch((e) => {
      if (!isMissingEndpoint(e)) throw e;
      return Promise.all([getBudgetCategories(), getBudgetSummary(month, accountId), getBudgetAccounts().catch(() => [])])
        .then(([categories, summary, accounts]) => ({ categories, accounts, summary }));
    })
    .finally(() => pendingOverview.delete(key));
  pendingOverview.set(key, request);
  return request;
};

export const getShoppingLists = () =>
  apiClient.get('/budget/shopping-lists/', SLOW).then((r) => list(r.data).map(normalizeShoppingList));
export const createShoppingList = (title) =>
  apiClient.post('/budget/shopping-lists/', { title }, SLOW).then((r) => normalizeShoppingList(r.data));
export const deleteShoppingList = (id) => apiClient.delete(`/budget/shopping-lists/${id}/`, SLOW);
export const createShoppingItem = (listId, { name, quantity = 1, unit = 'pcs' }) =>
  apiClient.post('/budget/shopping-items/', { list_id: listId, name, quantity, unit }, SLOW).then((r) => normalizeItem(r.data));
export const updateShoppingItem = (itemId, payload) =>
  apiClient.patch(`/budget/shopping-items/${itemId}/`, payload, SLOW).then((r) => normalizeItem(r.data));
export const setShoppingItemPurchased = (itemId, isPurchased) => updateShoppingItem(itemId, { is_purchased: isPurchased });
export const deleteShoppingItem = (itemId) => apiClient.delete(`/budget/shopping-items/${itemId}/`, SLOW);
