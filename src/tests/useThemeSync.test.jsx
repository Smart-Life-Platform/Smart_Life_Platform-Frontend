import { renderHook, waitFor } from '@testing-library/react';
import useThemeSync from '../hooks/useThemeSync';
import { fetchProfile } from '../api/settingsApi';
import { applyTheme } from '../utils/theme';

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'user-1' } }),
}));
jest.mock('../api/settingsApi', () => ({
  fetchProfile: jest.fn(),
}));

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  fetchProfile.mockReset();
});

test('loads the saved profile theme when no local preference exists', async () => {
  fetchProfile.mockResolvedValue({ theme: 'dark' });

  renderHook(() => useThemeSync());

  await waitFor(() => {
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  });
  expect(window.localStorage.getItem('smart-life-theme')).toBe('dark');
});

test('keeps an explicit local theme when profile data loads after login', async () => {
  applyTheme('dark');
  fetchProfile.mockResolvedValue({ theme: 'light' });

  renderHook(() => useThemeSync());

  expect(fetchProfile).not.toHaveBeenCalled();
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
});
