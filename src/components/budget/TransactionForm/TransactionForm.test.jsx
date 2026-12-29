import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import TransactionForm from './TransactionForm';

jest.mock('@iconscout/react-unicons', () => new Proxy({}, { get: () => () => null }));

const categories = [{ id: 7, name: 'Food', type: 'expense' }, { id: 8, name: 'Salary', type: 'income' }];

describe('TransactionForm', () => {
  it('поля Account немає, а транзакція відправляється без account_id', async () => {
    const onAdd = jest.fn().mockResolvedValue(true);
    render(<TransactionForm categories={categories} onAdd={onAdd} />);
    expect(screen.queryByRole('button', { name: 'Account' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: '25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Category' }));
    fireEvent.click(screen.getByRole('option', { name: 'Food' }));
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));
    await waitFor(() => expect(onAdd).toHaveBeenCalled());
    expect(onAdd.mock.calls[0][0]).toMatchObject({ amount: 25, category_id: 7, type: 'expense' });
    expect(onAdd.mock.calls[0][0]).not.toHaveProperty('account_id');
  });
});
