import { fireEvent, render, screen } from '@testing-library/react';
import ExportMenu from './ExportMenu';
import { exportTransactions } from '../exportTransactions';

jest.mock('@iconscout/react-unicons', () => new Proxy({}, { get: () => () => null }));
jest.mock('../exportTransactions', () => ({ exportTransactions: jest.fn() }));

const categories = [{ id: 1, name: 'Food' }];
const records = [{ id: 1, type: 'expense', amount: 5, category_id: 1, date: '2026-12-01' }];

beforeEach(() => jest.clearAllMocks());

describe('ExportMenu', () => {
  it('меню з двома форматами відкривається за кліком', () => {
    render(<ExportMenu records={records} categories={categories} period="2026-12" />);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Export/ }));
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['CSV (.csv)', 'Excel (.xlsx)']);
  });

  it.each([['CSV (.csv)', 'csv'], ['Excel (.xlsx)', 'xlsx']])('%s експортує поточні записи й закриває меню', (label, format) => {
    render(<ExportMenu records={records} categories={categories} period="2026-12" />);
    fireEvent.click(screen.getByRole('button', { name: /Export/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: label }));
    expect(exportTransactions).toHaveBeenCalledWith(format, records, categories, '2026-12');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('Esc і клік поза меню закривають його', () => {
    render(<div><span>outside</span><ExportMenu records={records} categories={categories} period="all" /></div>);
    fireEvent.click(screen.getByRole('button', { name: /Export/ }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Export/ }));
    fireEvent.mouseDown(screen.getByText('outside'));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('без транзакцій кнопка вимкнена', () => {
    render(<ExportMenu records={[]} categories={categories} period="2026-12" />);
    const button = screen.getByRole('button', { name: /Export/ });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
