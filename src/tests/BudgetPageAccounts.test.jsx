import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import BudgetPage from '../pages/BudgetPage';
import * as api from '../api/budgetApi';

jest.mock('@iconscout/react-unicons', () => new Proxy({}, { get: () => () => null }));
jest.mock('../components/budget/ExpensesChart/ExpensesChart', () => () => null);
jest.mock('../api/budgetApi', () => ({
  getBudgetOverview: jest.fn(), getBudgetSummary: jest.fn(), getBudgetRecords: jest.fn(), getShoppingLists: jest.fn(),
  updateBudgetCategory: jest.fn(), createBudgetRecord: jest.fn(), deleteBudgetRecord: jest.fn(),
  createShoppingList: jest.fn(), deleteShoppingList: jest.fn(), createShoppingItem: jest.fn(),
  updateShoppingItem: jest.fn(), setShoppingItemPurchased: jest.fn(), deleteShoppingItem: jest.fn(),
}));

const category = { id: 1, name: 'Food', type: 'expense', icon: 'basket', color: '#6b5bd2', monthly_limit: 100 };
const accounts = [{ id: 1, name: 'Main Card' }, { id: 2, name: 'Cash' }];
const summary = (expense) => ({ month: '2026-12', income: 0, expense, balance: -expense, by_category: [] });

const pickAccount = (name) => {
  fireEvent.click(screen.getAllByRole('button', { name: 'Account' })[0]);
  fireEvent.click(screen.getByRole('option', { name }));
};

beforeEach(() => {
  jest.clearAllMocks();
  api.getBudgetOverview.mockResolvedValue({ categories: [category], accounts, summary: summary(400) });
  api.getBudgetSummary.mockImplementation(async (month, accountId) => summary(accountId === 2 ? 50 : 400));
  api.getBudgetRecords.mockResolvedValue([]);
  api.getShoppingLists.mockResolvedValue([]);
});

describe('BudgetPage: рахунки', () => {
  it('рахунки приходять з overview, додаткового запиту за ними немає', async () => {
    render(<BudgetPage />);
    await screen.findByText('Expense Categories');
    fireEvent.click(screen.getByRole('button', { name: 'Account' }));
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['All Accounts', 'Main Card', 'Cash']);
    expect(api.getBudgetOverview).toHaveBeenCalledTimes(1);
  });

  it('вибір рахунку запитує лише підсумок цього рахунку', async () => {
    render(<BudgetPage />);
    await screen.findByText('Expense Categories');
    pickAccount('Cash');
    await waitFor(() => expect(api.getBudgetSummary).toHaveBeenCalledWith(expect.any(String), 2));
    expect(api.getBudgetOverview).toHaveBeenCalledTimes(1);
    expect(await screen.findAllByText(/50/)).not.toHaveLength(0);
  });

  it('повернення до «All Accounts» знову запитує підсумок без фільтра', async () => {
    render(<BudgetPage />);
    await screen.findByText('Expense Categories');
    pickAccount('Cash');
    await waitFor(() => expect(api.getBudgetSummary).toHaveBeenCalledTimes(1));
    pickAccount('All Accounts');
    await waitFor(() => expect(api.getBudgetSummary).toHaveBeenLastCalledWith(expect.any(String), 'all'));
  });

  it('історія транзакцій фільтрується за рахунком і перезавантажується при його зміні', async () => {
    render(<BudgetPage />);
    await screen.findByText('Expense Categories');
    fireEvent.click(screen.getByRole('button', { name: 'Transactions' }));
    await waitFor(() => expect(api.getBudgetRecords).toHaveBeenCalledTimes(1));
    expect(api.getBudgetRecords.mock.calls[0][0]).not.toHaveProperty('account_id');
    pickAccount('Main Card');
    await waitFor(() => expect(api.getBudgetRecords).toHaveBeenCalledTimes(2));
    expect(api.getBudgetRecords.mock.calls[1][0]).toMatchObject({ account_id: 1 });
  });

  it('нова транзакція зберігається з рахунком, вибраним угорі', async () => {
    api.createBudgetRecord.mockResolvedValue({ id: 9 });
    render(<BudgetPage />);
    await screen.findByText('Expense Categories');
    pickAccount('Cash');
    fireEvent.click(screen.getByRole('button', { name: 'Transactions' }));
    await screen.findByText('Add a transaction');
    const form = within(document.querySelector('.tx-form'));
    expect(form.getByRole('button', { name: 'Account' })).toHaveTextContent('Cash');
    fireEvent.change(form.getByLabelText(/Amount/), { target: { value: '30' } });
    fireEvent.click(form.getByRole('button', { name: 'Category' }));
    fireEvent.click(screen.getByRole('option', { name: 'Food' }));
    fireEvent.click(form.getByRole('button', { name: /Save/ }));
    await waitFor(() => expect(api.createBudgetRecord).toHaveBeenCalled());
    expect(api.createBudgetRecord.mock.calls[0][0]).toMatchObject({ amount: 30, category_id: 1, account_id: 2 });
  });
});
