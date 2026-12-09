import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import TransactionForm from './TransactionForm';

jest.mock('@iconscout/react-unicons', () => new Proxy({}, { get: () => () => null }));

const categories = [{ id: 7, name: 'Food', type: 'expense' }, { id: 8, name: 'Salary', type: 'income' }];
const accounts = [{ id: 1, name: 'Main Card' }, { id: 2, name: 'Cash' }];

const fill = async (onAdd, props = {}) => {
  render(<TransactionForm categories={categories} accounts={accounts} accountId="all" onAdd={onAdd} {...props} />);
  fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: '25' } });
  fireEvent.click(screen.getByRole('button', { name: 'Category' }));
  fireEvent.click(screen.getByRole('option', { name: 'Food' }));
};

describe('TransactionForm: рахунок', () => {
  it('для «All Accounts» пропонує перший рахунок і відправляє його id', async () => {
    const onAdd = jest.fn().mockResolvedValue(true);
    await fill(onAdd);
    expect(screen.getByRole('button', { name: 'Account' })).toHaveTextContent('Main Card');
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));
    await waitFor(() => expect(onAdd).toHaveBeenCalled());
    expect(onAdd.mock.calls[0][0]).toMatchObject({ amount: 25, category_id: 7, account_id: 1 });
  });

  it('підставляє рахунок, вибраний угорі сторінки', async () => {
    const onAdd = jest.fn().mockResolvedValue(true);
    await fill(onAdd, { accountId: 2 });
    expect(screen.getByRole('button', { name: 'Account' })).toHaveTextContent('Cash');
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));
    await waitFor(() => expect(onAdd).toHaveBeenCalled());
    expect(onAdd.mock.calls[0][0].account_id).toBe(2);
  });

  it('користувач може вибрати інший рахунок у формі', async () => {
    const onAdd = jest.fn().mockResolvedValue(true);
    await fill(onAdd);
    fireEvent.click(screen.getByRole('button', { name: 'Account' }));
    fireEvent.click(screen.getByRole('option', { name: 'Cash' }));
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));
    await waitFor(() => expect(onAdd).toHaveBeenCalled());
    expect(onAdd.mock.calls[0][0].account_id).toBe(2);
  });

  it('без рахунків поле не показується і account_id не відправляється', async () => {
    const onAdd = jest.fn().mockResolvedValue(true);
    await fill(onAdd, { accounts: [] });
    expect(screen.queryByRole('button', { name: 'Account' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));
    await waitFor(() => expect(onAdd).toHaveBeenCalled());
    expect(onAdd.mock.calls[0][0].account_id).toBeUndefined();
  });
});
