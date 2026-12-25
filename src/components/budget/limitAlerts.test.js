import { overLimitCategories, alertKey, readDismissed, saveDismissed } from './limitAlerts';

const cat = (id, name, monthly_limit) => ({ id, name, monthly_limit });

describe('overLimitCategories', () => {
  it('повертає лише категорії, де витрати більші за ліміт, найбільше перевищення першим', () => {
    const items = [
      { category: cat(1, 'Groceries', 6000), total: 6400 },
      { category: cat(2, 'Cafés', 2000), total: 1130 },
      { category: cat(3, 'Taxi', 1000), total: 2500 },
    ];
    expect(overLimitCategories(items)).toEqual([
      { id: 3, name: 'Taxi', total: 2500, limit: 1000, over: 1500 },
      { id: 1, name: 'Groceries', total: 6400, limit: 6000, over: 400 },
    ]);
  });

  it('рівно в ліміт — це ще не перевищення', () => {
    expect(overLimitCategories([{ category: cat(1, 'A', 100), total: 100 }])).toEqual([]);
  });

  it('ліміт 0 або порожній означає «не задано»: не сповіщаємо', () => {
    expect(overLimitCategories([
      { category: cat(1, 'A', 0), total: 500 },
      { category: cat(2, 'B', null), total: 500 },
      { category: cat(3, 'C'), total: 500 },
    ])).toEqual([]);
  });

  it('суми й ліміти, що прийшли рядками, порівнюються як числа', () => {
    const [item] = overLimitCategories([{ category: cat(1, 'A', '900'), total: '1000.50' }]);
    expect(item).toMatchObject({ limit: 900, total: 1000.5, over: 100.5 });
  });

  it('порожні або неповні дані не ламають функцію', () => {
    expect(overLimitCategories(undefined)).toEqual([]);
    expect(overLimitCategories([{ category: undefined, total: 5 }])).toEqual([]);
  });
});

describe('закриті банери', () => {
  beforeEach(() => window.localStorage.clear());

  it('ключ залежить від місяця, категорії й ліміту', () => {
    expect(alertKey('2026-12', { id: 1, limit: 6000 })).toBe('2026-12:1:6000');
    expect(alertKey('2026-12', { id: 1, limit: 7000 })).not.toBe(alertKey('2026-12', { id: 1, limit: 6000 }));
  });

  it('збереження й читання', () => {
    saveDismissed(['a', 'b']);
    expect(readDismissed()).toEqual(['a', 'b']);
  });

  it('зіпсоване сховище дає порожній список', () => {
    window.localStorage.setItem('budget-dismissed-limit-alerts', '{oops');
    expect(readDismissed()).toEqual([]);
    window.localStorage.setItem('budget-dismissed-limit-alerts', '{"a":1}');
    expect(readDismissed()).toEqual([]);
  });

  it('недоступне сховище не кидає помилку', () => {
    const spy = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
    expect(() => saveDismissed(['x'])).not.toThrow();
    spy.mockRestore();
  });

  it('зберігає не більше 100 останніх ключів', () => {
    saveDismissed(Array.from({ length: 150 }, (_, i) => `k${i}`));
    const saved = readDismissed();
    expect(saved).toHaveLength(100);
    expect(saved[0]).toBe('k50');
  });
});
