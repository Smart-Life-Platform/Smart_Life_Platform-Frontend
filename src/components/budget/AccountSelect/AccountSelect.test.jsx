import { fireEvent, render, screen } from '@testing-library/react';
import AccountSelect from './AccountSelect';

jest.mock('@iconscout/react-unicons', () => new Proxy({}, { get: () => () => null }));

const accounts = [
  { id: 1, name: 'Main Card' }, { id: 2, name: 'Cash' }, { id: 3, name: 'Savings Account' },
  { id: 4, name: 'Credit Card' }, { id: 5, name: 'Secondary Card' },
];

describe('AccountSelect (макет «All Accounts»)', () => {
  it('показує «All Accounts» і всі рахунки в порядку макета', () => {
    render(<AccountSelect accounts={accounts} value="all" onChange={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Account' }));
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
      'All Accounts', 'Main Card', 'Cash', 'Savings Account', 'Credit Card', 'Secondary Card',
    ]);
  });

  it('вибраний пункт позначений', () => {
    render(<AccountSelect accounts={accounts} value={2} onChange={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Account' }));
    expect(screen.getByRole('option', { name: 'Cash' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('option', { name: 'All Accounts' })).toHaveAttribute('aria-selected', 'false');
  });

  it('вибір рахунку викликає onChange з його id, а повернення до All — з "all"', () => {
    const onChange = jest.fn();
    const { rerender } = render(<AccountSelect accounts={accounts} value="all" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Account' }));
    fireEvent.click(screen.getByRole('option', { name: 'Savings Account' }));
    expect(onChange).toHaveBeenLastCalledWith(3);
    rerender(<AccountSelect accounts={accounts} value={3} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Account' }));
    fireEvent.click(screen.getByRole('option', { name: 'All Accounts' }));
    expect(onChange).toHaveBeenLastCalledWith('all');
  });

  it('без рахунків (старий бекенд) лишається лише «All Accounts»', () => {
    render(<AccountSelect value="all" onChange={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Account' }));
    expect(screen.getAllByRole('option')).toHaveLength(1);
  });
});
