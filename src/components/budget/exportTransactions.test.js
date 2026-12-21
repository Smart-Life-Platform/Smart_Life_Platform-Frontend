import {
  buildExportRows, toCsv, toXlsxBytes, exportFileName, exportTransactions, EXPORT_HEADERS,
} from './exportTransactions';

const categories = [{ id: 1, name: 'Groceries' }, { id: 2, name: 'Salary' }, { id: 3, name: 'Cafés, "Restaurants"' }];
const records = [
  { id: 1, type: 'expense', amount: 2150.5, category_id: 1, date: '2026-10-16', description: 'Groceries for the week' },
  { id: 2, type: 'income', amount: 26500, category_id: 2, date: '2026-10-20', description: '' },
  { id: 3, type: 'expense', amount: 780, category_id: 3, date: '2026-10-11', description: '=HYPERLINK("http://x")' },
];

describe('buildExportRows', () => {
  it('нові зверху, сума зі знаком, назви категорій замість id', () => {
    const rows = buildExportRows(records, categories);
    expect(rows.map((r) => r.date)).toEqual(['2026-10-20', '2026-10-16', '2026-10-11']);
    expect(rows[0]).toMatchObject({ type: 'Income', category: 'Salary', amount: 26500 });
    expect(rows[1]).toMatchObject({ type: 'Expense', category: 'Groceries', amount: -2150.5 });
  });

  it('суми, що прийшли рядком, стають числами, а невідома категорія — порожньою', () => {
    const rows = buildExportRows([{ type: 'expense', amount: '10.00', category_id: 99, date: '2026-01-02' }], categories);
    expect(rows[0]).toMatchObject({ amount: -10, category: '', description: '' });
  });

  it('не змінює вхідний масив', () => {
    const copy = [...records];
    buildExportRows(records, categories);
    expect(records).toEqual(copy);
  });
});

describe('toCsv', () => {
  const csv = toCsv(buildExportRows(records, categories));
  const lines = csv.replace('\uFEFF', '').trimEnd().split('\r\n');

  it('починається з BOM і заголовка', () => {
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(lines[0]).toBe('Date,Type,Category,Description,"Amount, ₴"');
    expect(EXPORT_HEADERS).toHaveLength(5);
  });

  it('суми з крапкою й двома знаками', () => {
    expect(lines[1]).toBe('2026-10-20,Income,Salary,,26500.00');
    expect(lines[2]).toBe('2026-10-16,Expense,Groceries,Groceries for the week,-2150.50');
  });

  it('коми й лапки в тексті екрануються', () => {
    expect(lines[3]).toContain('"Cafés, ""Restaurants"""');
  });

  it('текст, що починається з «=», не виконається як формула', () => {
    expect(lines[3]).toContain(`"'=HYPERLINK(""http://x"")"`);
  });

  it('переноси рядків усередині опису лишаються в одній клітинці', () => {
    const out = toCsv(buildExportRows([{ type: 'expense', amount: 1, category_id: 1, date: '2026-01-01', description: 'a\nb' }], categories));
    expect(out).toContain('"a\nb"');
  });
});

describe('toXlsxBytes', () => {
  const bytes = toXlsxBytes(buildExportRows(records, categories));
  const text = Buffer.from(bytes).toString('latin1');

  it('це ZIP із потрібними частинами пакета', () => {
    expect(Buffer.from(bytes.slice(0, 2)).toString()).toBe('PK');
    ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/styles.xml', 'xl/worksheets/sheet1.xml'].forEach((name) => {
      expect(text).toContain(name);
    });
  });

  it('дані на аркуші: суми числами, формула лишається текстом', () => {
    const sheet = Buffer.from(bytes).toString('utf8');
    expect(sheet).toContain('<v>-2150.5</v>');
    expect(sheet).toContain('<v>26500</v>');
    expect(sheet).toContain('t="inlineStr"');
    expect(sheet).toContain('=HYPERLINK(&quot;http://x&quot;)');
    expect(sheet).not.toMatch(/<f>/);
  });

  it('керівні символи в тексті не ламають XML, а табуляція й переноси лишаються', () => {
    const sheet = Buffer.from(toXlsxBytes(buildExportRows(
      [{ type: 'expense', amount: 1, category_id: 1, date: '2026-01-01', description: 'a\u0001b\tc\nd' }], categories,
    ))).toString('utf8');
    expect(sheet).toContain('a b\tc\nd');
  });

  it('порожній список дає лише заголовок', () => {
    const empty = Buffer.from(toXlsxBytes([])).toString('utf8');
    expect(empty).toContain('Amount, ₴');
    expect(empty).toContain('A1:E1');
  });
});

describe('exportFileName', () => {
  it('місяць або all', () => {
    expect(exportFileName('2026-12', 'csv')).toBe('transactions-2026-12.csv');
    expect(exportFileName('all', 'xlsx')).toBe('transactions-all.xlsx');
    expect(exportFileName(undefined, 'csv')).toBe('transactions-all.csv');
  });
});

describe('exportTransactions', () => {
  beforeEach(() => {
    global.URL.createObjectURL = jest.fn(() => 'blob:test');
    global.URL.revokeObjectURL = jest.fn();
  });

  it.each([['csv', 'transactions-2026-10.csv', 'text/csv'], ['xlsx', 'transactions-2026-10.xlsx', 'spreadsheetml.sheet']])(
    'формат %s завантажується як %s', (format, name, type) => {
      const clicked = [];
      const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function onClick() { clicked.push(this.download); });
      exportTransactions(format, records, categories, '2026-10');
      expect(clicked).toEqual([name]);
      expect(URL.createObjectURL.mock.calls[0][0].type).toContain(type);
      click.mockRestore();
    },
  );
});
