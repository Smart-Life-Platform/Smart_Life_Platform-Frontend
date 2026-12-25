import { fireEvent, render, screen } from '@testing-library/react';
import LimitAlert from './LimitAlert';

jest.mock('@iconscout/react-unicons', () => new Proxy({}, { get: () => () => null }));
jest.mock('../budgetUtils', () => ({ formatMoney: (n) => `${n} ₴` }));

const item = (id, name, total, limit) => ({ id, name, total, limit, over: total - limit });

describe('LimitAlert', () => {
  it('нічого не показує без перевищень', () => {
    const { container } = render(<LimitAlert items={[]} onView={() => {}} onDismiss={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('показує категорію, витрати, ліміт і суму перевищення', () => {
    render(<LimitAlert items={[item(1, 'Groceries', 6400, 6000)]} onView={() => {}} onDismiss={() => {}} />);
    expect(screen.getByText('Budget limit exceeded')).toBeInTheDocument();
    expect(screen.getByText('Groceries')).toBeInTheDocument();
    expect(screen.getByText(/6400 ₴ \/ 6000 ₴/)).toBeInTheDocument();
    expect(screen.getByText('(+400 ₴)')).toBeInTheDocument();
  });

  it('для кількох категорій показує лічильник і не більше трьох рядків', () => {
    const items = [1, 2, 3, 4, 5].map((i) => item(i, `Cat ${i}`, 200, 100));
    render(<LimitAlert items={items} onView={() => {}} onDismiss={() => {}} />);
    expect(screen.getByText('Budget limit exceeded in 5 categories')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText('and 2 more')).toBeInTheDocument();
  });

  it('кнопки «View limits» і закриття викликають обробники', () => {
    const onView = jest.fn();
    const onDismiss = jest.fn();
    render(<LimitAlert items={[item(1, 'A', 2, 1)]} onView={onView} onDismiss={onDismiss} />);
    fireEvent.click(screen.getByRole('button', { name: 'View limits' }));
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss limit alert' }));
    expect(onView).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('без onView кнопки «View limits» немає', () => {
    render(<LimitAlert items={[item(1, 'A', 2, 1)]} onDismiss={() => {}} />);
    expect(screen.queryByRole('button', { name: 'View limits' })).not.toBeInTheDocument();
  });
});
