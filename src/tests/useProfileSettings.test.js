import { act, renderHook, waitFor } from '@testing-library/react';
import useProfileSettings from '../hooks/useProfileSettings';
import { useAuth } from '../context/AuthContext';
import { fetchProfileSettings, saveProfileSettings } from '../api/settingsApi';

jest.mock('../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../api/settingsApi', () => ({
  fetchProfileSettings: jest.fn(),
  saveProfileSettings: jest.fn(),
}));

const authValue = { user: { id: 'user-1' } };
const WAIT = { timeout: 3000 };

async function loadHook() {
  const hook = renderHook(() => useProfileSettings());
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook;
}

describe('useProfileSettings', () => {
  beforeEach(() => {
    useAuth.mockReturnValue(authValue);
    fetchProfileSettings.mockResolvedValue({
      timezone: 'Europe/Kyiv',
      settings: { preferences: { schedulingWeeks: 3 } },
    });
    saveProfileSettings.mockResolvedValue({});
  });

  test('merges saved settings with the defaults', async () => {
    const { result } = await loadHook();
    expect(fetchProfileSettings).toHaveBeenCalledWith('user-1');
    expect(result.current.timezone).toBe('Europe/Kyiv');
    expect(result.current.settings.preferences.schedulingWeeks).toBe(3);
    expect(result.current.settings.preferences.aiEnabled).toBe(true);
  });

  test('remembers the saved time zone in a cookie', async () => {
    await loadHook();
    expect(document.cookie).toContain('timezone=Europe%2FKyiv');
  });

  test('uses the browser time zone when the profile still has UTC', async () => {
    fetchProfileSettings.mockResolvedValue({ timezone: 'UTC', settings: {} });
    const { result } = await loadHook();
    expect(result.current.timezone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  });

  test('falls back to defaults when loading fails', async () => {
    fetchProfileSettings.mockRejectedValue(new Error('permission denied for table profiles'));
    const { result } = await loadHook();
    expect(result.current.status).toBe('error');
    expect(result.current.error).toBe('permission denied for table profiles');
    expect(result.current.settings.preferences.aiEnabled).toBe(true);
  });

  test('saves a change after a short delay', async () => {
    const { result } = await loadHook();
    act(() => {
      result.current.updateSettings({ preferences: { schedulingWeeks: 2 } });
    });
    expect(result.current.status).toBe('saving');
    expect(result.current.settings.preferences.schedulingWeeks).toBe(2);

    await waitFor(() => expect(saveProfileSettings).toHaveBeenCalledTimes(1), WAIT);
    const [userId, patch] = saveProfileSettings.mock.calls[0];
    expect(userId).toBe('user-1');
    expect(patch.settings.preferences.schedulingWeeks).toBe(2);
    expect(patch).not.toHaveProperty('timezone');
    await waitFor(() => expect(result.current.status).toBe('saved'), WAIT);
  });

  test('sends quick successive changes as one request', async () => {
    const { result } = await loadHook();
    act(() => {
      result.current.updateSettings({ preferences: { schedulingWeeks: 4 } });
      result.current.updateSettings({ calendars: { holidaysEnabled: true } });
    });

    await waitFor(() => expect(saveProfileSettings).toHaveBeenCalledTimes(1), WAIT);
    const { settings } = saveProfileSettings.mock.calls[0][1];
    expect(settings.preferences.schedulingWeeks).toBe(4);
    expect(settings.calendars.holidaysEnabled).toBe(true);
  });

  test('saves only the time zone when only it changed', async () => {
    const { result } = await loadHook();
    act(() => {
      result.current.updateTimezone('Asia/Tokyo');
    });
    await waitFor(() => expect(saveProfileSettings).toHaveBeenCalledTimes(1), WAIT);
    expect(saveProfileSettings).toHaveBeenCalledWith('user-1', { timezone: 'Asia/Tokyo' });
    expect(document.cookie).toContain('timezone=Asia%2FTokyo');
  });

  test('shows an error when saving fails', async () => {
    saveProfileSettings.mockRejectedValue(new Error('permission denied for table profiles'));
    const { result } = await loadHook();
    act(() => {
      result.current.updateSettings({ preferences: { aiEnabled: false } });
    });
    await waitFor(() => expect(result.current.status).toBe('error'), WAIT);
    expect(result.current.error).toBe('permission denied for table profiles');
  });
});
