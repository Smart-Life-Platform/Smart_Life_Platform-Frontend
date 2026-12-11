import { applyTheme, normalizeTheme, readLocalTheme, setDocumentTheme } from '../utils/theme';

describe('theme helpers', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('normalizeTheme treats anything except "dark" as light', () => {
    expect(normalizeTheme('dark')).toBe('dark');
    expect(normalizeTheme('light')).toBe('light');
    expect(normalizeTheme('system')).toBe('light');
    expect(normalizeTheme(undefined)).toBe('light');
    expect(normalizeTheme(null)).toBe('light');
  });

  test('setDocumentTheme only changes the attribute, not the storage', () => {
    setDocumentTheme('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(window.localStorage.getItem('smart-life-theme')).toBeNull();
  });

  test('applyTheme sets the attribute and remembers the choice', () => {
    applyTheme('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(readLocalTheme()).toBe('dark');
    applyTheme('light');
    expect(readLocalTheme()).toBe('light');
  });

  test('readLocalTheme defaults to light when nothing is stored', () => {
    expect(readLocalTheme()).toBe('light');
  });

  test('works when the storage is blocked', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readLocalTheme()).toBe('light');
    expect(() => applyTheme('dark')).not.toThrow();
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });
});
