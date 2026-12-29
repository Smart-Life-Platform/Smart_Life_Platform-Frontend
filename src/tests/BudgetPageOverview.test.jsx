import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import BudgetPage from '../pages/BudgetPage';
import * as api from '../api/budgetApi';
import { exportTransactions } from '../components/budget/exportTransactions';

jest.mock('@iconscout/react-unicons', () => new Proxy({}, { get: () => () => null }));
jest.mock('../components/budget/ExpensesChart/ExpensesChart', () => () => null); // recharts не потрібен
jest.mock('../components/budget/exportTransactions', () => ({ exportTransactions: jest.fn() }));
jest.mock('../api/budgetApi', () => ({
  getBudgetOverview: jest.fn(), getBudgetSummary: jest.fn(), getBudgetRecords: jest.fn(), getShoppingLists: jest.fn(),
  updateBudgetCategory: jest.fn(), createBudgetRecord: jest.fn(), deleteBudgetRecord: jest.fn(),
  createShoppingList: jest.fn(), deleteShoppingList: jest.fn(), createShoppingItem: jest.fn(),
  updateShoppingItem: jest.fn(), setShoppingItemPurchased: jest.fn(), deleteShoppingItem: jest.fn(),
}));

const key = (offset = 0) => {
  const d = new Date(new Date().getFullYear(), new Date().getMonth() + offset, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const category = { id: 1, name: 'Food', type: 'expense', icon: 'basket', color: '#6b5bd2', monthly_limit: 100 };
const summary = (month, expense = 40) => ({ month, income: 100, expense, balance: 100 - expense, by_category: [{ category_id: 1, total: expense, percent: 100 }] });

beforeEach(() => {
  jest.clearAllMocks();
  api.getBudgetOverview.mockImplementation(async (month) => ({ categories: [category], summary: summary(month) }));
  api.getBudgetSummary.mockImplementation(async (month) => summary(month, 55));
  api.getBudgetRecords.mockResolvedValue([]);
  api.getShoppingLists.mockResolvedValue([]);
});

describe('BudgetPage: початкове завантаження', () => {
  it('Overview робить один запит overview без окремих categories/summary, покупок і транзакцій', async () => {
    render(<BudgetPage />);
    await screen.findByText('Expense Categories');
    expect(api.getBudgetOverview).toHaveBeenCalledTimes(1);
    expect(api.getBudgetOverview).toHaveBeenCalledWith(key());
    expect(api.getBudgetSummary).not.toHaveBeenCalled();
    expect(api.getShoppingLists).not.toHaveBeenCalled();
    expect(api.getBudgetRecords).not.toHaveBeenCalled();
  });

  it('вибору рахунку немає ні в шапці, ні у формі транзакції, а історія запитується без account_id', async () => {
    render(<BudgetPage />);
    await screen.findByText('Expense Categories');
    expect(screen.queryByRole('button', { name: 'Account' })).not.toBeInTheDocument();
    expect(screen.queryByText(/All Accounts/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Transactions' }));
    await screen.findByText('Add a transaction');
    expect(screen.queryByRole('button', { name: 'Account' })).not.toBeInTheDocument();
    await waitFor(() => expect(api.getBudgetRecords).toHaveBeenCalled());
    expect(api.getBudgetRecords.mock.calls[0][0]).not.toHaveProperty('account_id');
  });

  it('кнопка Export на вкладці Transactions віддає поточні записи й місяць', async () => {
    const records = [{ id: 1, type: 'expense', amount: 5, category_id: 1, date: `${key()}-01`, description: '' }];
    api.getBudgetRecords.mockResolvedValue(records);
    render(<BudgetPage />);
    await screen.findByText('Expense Categories');
    fireEvent.click(screen.getByRole('button', { name: 'Transactions' }));
    await screen.findByText('Add a transaction');
    await waitFor(() => expect(screen.getByRole('button', { name: /Export/ })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: /Export/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'CSV (.csv)' }));
    expect(exportTransactions).toHaveBeenCalledWith('csv', records, [expect.objectContaining({ id: 1 })], key());
  });

  it('зміна місяця запитує лише підсумок: категорії вже є', async () => {
    render(<BudgetPage />);
    await screen.findByText('Expense Categories');
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    await waitFor(() => expect(api.getBudgetSummary).toHaveBeenCalledWith(key(-1)));
    await screen.findByText('Expense Categories');
    expect(api.getBudgetOverview).toHaveBeenCalledTimes(1);
  });

  it('покупки вантажаться лише на своїй вкладці й один раз', async () => {
    render(<BudgetPage />);
    await screen.findByText('Expense Categories');
    fireEvent.click(screen.getByRole('button', { name: 'Shopping' }));
    await screen.findByText('No shopping lists yet');
    fireEvent.click(screen.getByRole('button', { name: 'Overview' }));
    fireEvent.click(screen.getByRole('button', { name: 'Shopping' }));
    await screen.findByText('No shopping lists yet');
    expect(api.getShoppingLists).toHaveBeenCalledTimes(1);
  });

  it('помилка показує банер, а Retry повторює overview (і категорії теж)', async () => {
    api.getBudgetOverview.mockRejectedValueOnce(new Error('Сервер недоступний'));
    render(<BudgetPage />);
    await screen.findByText('Сервер недоступний');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await screen.findByText('Expense Categories');
    expect(api.getBudgetOverview).toHaveBeenCalledTimes(2);
    expect(api.getBudgetSummary).not.toHaveBeenCalled();
  });

  it('після Retry зі збереженими категоріями знову береться overview, а не лише підсумок', async () => {
    render(<BudgetPage />);
    await screen.findByText('Expense Categories');
    api.getBudgetSummary.mockRejectedValueOnce(new Error('Збій підсумку'));
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    await screen.findByText('Збій підсумку');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(api.getBudgetOverview).toHaveBeenCalledTimes(2));
  });

  it('транзакція оновлює лише підсумок активного місяця', async () => {
    api.createBudgetRecord.mockResolvedValue({ id: 9 });
    render(<BudgetPage />);
    await screen.findByText('Expense Categories');
    fireEvent.click(screen.getByRole('button', { name: 'Transactions' }));
    await screen.findByText('Add a transaction');
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '10' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Category' })[0]);
    fireEvent.click(screen.getByRole('option', { name: 'Food' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.createBudgetRecord).toHaveBeenCalled());
    await waitFor(() => expect(api.getBudgetSummary).toHaveBeenCalledWith(key()));
    expect(api.getBudgetOverview).toHaveBeenCalledTimes(1);
  });
});

describe('BudgetPage: перевищення ліміту', () => {
  const over = () => api.getBudgetOverview.mockImplementation(async (month) => ({ categories: [category], summary: summary(month, 250) }));
  beforeEach(() => window.localStorage.clear());

  it('без перевищення банера немає', async () => {
    render(<BudgetPage />);
    await screen.findByText('Expense Categories');
    expect(screen.queryByText('Budget limit exceeded')).not.toBeInTheDocument();
  });

  it('при перевищенні показує банер з категорією, а «View limits» відкриває вкладку Limits', async () => {
    over();
    render(<BudgetPage />);
    expect(await screen.findByText('Budget limit exceeded')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'View limits' }));
    expect(screen.getByRole('button', { name: 'Limits' })).toHaveClass('is-active');
    expect(screen.getByText('Budget limit exceeded')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'View limits' })).not.toBeInTheDocument();
  });

  it('закритий банер не повертається при перемиканні вкладок і після перезавантаження сторінки', async () => {
    over();
    const first = render(<BudgetPage />);
    await screen.findByText('Budget limit exceeded');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss limit alert' }));
    expect(screen.queryByText('Budget limit exceeded')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Transactions' }));
    fireEvent.click(screen.getByRole('button', { name: 'Overview' }));
    expect(screen.queryByText('Budget limit exceeded')).not.toBeInTheDocument();
    first.unmount();
    render(<BudgetPage />);
    await screen.findByText('Expense Categories');
    expect(screen.queryByText('Budget limit exceeded')).not.toBeInTheDocument();
  });

  it('після зміни ліміту банер з\'являється знову', async () => {
    over();
    const first = render(<BudgetPage />);
    await screen.findByText('Budget limit exceeded');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss limit alert' }));
    first.unmount();
    api.getBudgetOverview.mockImplementation(async (month) => ({ categories: [{ ...category, monthly_limit: 200 }], summary: summary(month, 250) }));
    render(<BudgetPage />);
    expect(await screen.findByText('Budget limit exceeded')).toBeInTheDocument();
  });

  it('на вкладці Shopping банера немає', async () => {
    over();
    render(<BudgetPage />);
    await screen.findByText('Budget limit exceeded');
    fireEvent.click(screen.getByRole('button', { name: 'Shopping' }));
    await screen.findByText('No shopping lists yet');
    expect(screen.queryByText('Budget limit exceeded')).not.toBeInTheDocument();
  });
});

