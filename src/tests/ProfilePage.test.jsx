import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ProfilePage from '../pages/ProfilePage';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { fetchProfile, saveProfile } from '../api/settingsApi';
import { deleteAvatar, getAvatarUrl, uploadAvatar } from '../api/avatarApi';

jest.mock('../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../lib/supabase', () => ({ supabase: { auth: { updateUser: jest.fn() } } }));
jest.mock('../api/settingsApi', () => ({ fetchProfile: jest.fn(), saveProfile: jest.fn() }));
jest.mock('../api/avatarApi', () => ({
  getAvatarUrl: jest.fn(),
  uploadAvatar: jest.fn(),
  deleteAvatar: jest.fn(),
}));
jest.mock('../components/integrations/GoogleCalendarCard', () => ({
  __esModule: true,
  default: () => null,
}));

const user = {
  id: 'user-1',
  email: 'anna@example.com',
  created_at: '2026-09-15T10:00:00Z',
  user_metadata: { full_name: 'Anna', phone_number: '+380 50 000 0000', location: 'Vinnytsia' },
};
const updateProfile = jest.fn();
const authValue = { user, updateProfile };

const PROFILE_ROW = { timezone: 'Europe/Kyiv', language: 'uk', theme: 'light', settings: {} };

function renderPage() {
  return render(
    <MemoryRouter>
      <ProfilePage />
    </MemoryRouter>,
  );
}

async function loadedPage() {
  const view = renderPage();
  await screen.findByDisplayValue('Anna');
  return view;
}

const saveButton = () => screen.getByRole('button', { name: 'Save changes' });
const cancelButton = () => screen.getByRole('button', { name: 'Cancel' });

describe('ProfilePage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    useAuth.mockReturnValue(authValue);
    updateProfile.mockResolvedValue(user);
    fetchProfile.mockResolvedValue(PROFILE_ROW);
    saveProfile.mockResolvedValue({ settings: {} });
    supabase.auth.updateUser.mockResolvedValue({ error: null });
    uploadAvatar.mockResolvedValue({ user, cleanupFailed: false });
    deleteAvatar.mockResolvedValue({ user, cleanupFailed: false });
  });

  test('shows the saved data and keeps Save disabled', async () => {
    await loadedPage();
    expect(screen.getByLabelText('Full name')).toHaveValue('Anna');
    expect(screen.getByLabelText('Email address')).toHaveValue('anna@example.com');
    expect(screen.getByLabelText('Email address')).toHaveAttribute('readonly');
    expect(screen.getByLabelText('Phone number')).toHaveValue('+380 50 000 0000');
    expect(screen.getByLabelText('Location')).toHaveValue('Vinnytsia');
    expect(screen.getByLabelText('Language')).toHaveValue('uk');
    expect(screen.getByLabelText('Time zone')).toHaveValue('Europe/Kyiv');
    expect(saveButton()).toBeDisabled();
    expect(cancelButton()).toBeDisabled();
  });

  test('shows a message when the profile cannot be loaded', async () => {
    fetchProfile.mockRejectedValue(new Error('permission denied for table profiles'));
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('permission denied for table profiles');
    expect(screen.queryByLabelText('Full name')).not.toBeInTheDocument();
  });

  test('an edit enables Save and Cancel restores the saved value', async () => {
    await loadedPage();
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Anna Maria' } });
    expect(saveButton()).toBeEnabled();

    fireEvent.click(cancelButton());
    expect(screen.getByLabelText('Full name')).toHaveValue('Anna');
    expect(saveButton()).toBeDisabled();
  });

  test('saves the name, contact data and preferences', async () => {
    await loadedPage();
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Anna Maria' } });
    fireEvent.change(screen.getByLabelText('Location'), { target: { value: 'Kyiv' } });
    fireEvent.click(saveButton());

    expect(await screen.findByText('Profile updated.')).toBeInTheDocument();
    expect(updateProfile).toHaveBeenCalledWith({ name: 'Anna Maria' });
    expect(supabase.auth.updateUser).toHaveBeenCalledWith({
      data: { phone_number: '+380 50 000 0000', location: 'Kyiv' },
    });
    expect(saveProfile).toHaveBeenCalledWith('user-1', {
      timezone: 'Europe/Kyiv',
      language: 'uk',
      theme: 'light',
      settings: expect.objectContaining({
        notifications: { dailyBriefing: true, deadlineReminders: true, weeklyReview: false },
      }),
    });
  });

  test('changing only the language does not touch the name or the contact data', async () => {
    await loadedPage();
    fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'en' } });
    fireEvent.click(saveButton());

    await waitFor(() => expect(saveProfile).toHaveBeenCalledTimes(1));
    expect(saveProfile.mock.calls[0][1].language).toBe('en');
    expect(updateProfile).not.toHaveBeenCalled();
    expect(supabase.auth.updateUser).not.toHaveBeenCalled();
  });

  test('rejects a phone number with letters and saves nothing', async () => {
    await loadedPage();
    fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: 'call me' } });
    fireEvent.click(saveButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Phone number may only contain digits, spaces and + ( ) -',
    );
    expect(saveProfile).not.toHaveBeenCalled();
    expect(supabase.auth.updateUser).not.toHaveBeenCalled();
  });

  test('shows the error when saving fails', async () => {
    saveProfile.mockRejectedValue(new Error('permission denied for table profiles'));
    await loadedPage();
    fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'en' } });
    fireEvent.click(saveButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('permission denied for table profiles');
  });

  test('the theme is only a preview until saved, Cancel puts it back', async () => {
    await loadedPage();
    fireEvent.click(screen.getByRole('button', { name: /dark theme/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(saveButton()).toBeEnabled();

    fireEvent.click(cancelButton());
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(saveButton()).toBeDisabled();
  });

  test('a saved theme is stored and applied', async () => {
    await loadedPage();
    fireEvent.click(screen.getByRole('button', { name: /dark theme/i }));
    fireEvent.click(saveButton());

    expect(await screen.findByText('Profile updated.')).toBeInTheDocument();
    expect(saveProfile.mock.calls[0][1].theme).toBe('dark');
    expect(window.localStorage.getItem('smart-life-theme')).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  test('leaving the page with an unsaved preview restores the stored theme', async () => {
    const { unmount } = await loadedPage();
    fireEvent.click(screen.getByRole('button', { name: /dark theme/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    unmount();
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  test('a notification switch changes the draft', async () => {
    await loadedPage();
    const weekly = screen.getByRole('switch', { name: 'Weekly review' });
    expect(weekly).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(weekly);
    expect(weekly).toHaveAttribute('aria-checked', 'true');
    expect(saveButton()).toBeEnabled();
  });

  test('uploads a new photo', async () => {
    await loadedPage();
    const file = new File(['img'], 'me.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('Change photo'), { target: { files: [file] } });

    expect(await screen.findByText('Profile photo updated.')).toBeInTheDocument();
    expect(uploadAvatar).toHaveBeenCalledWith(file);
  });

  test('removes the current photo', async () => {
    getAvatarUrl.mockReturnValue('https://example.com/avatar.png');
    await loadedPage();
    fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }));

    expect(await screen.findByText('Profile photo removed.')).toBeInTheDocument();
    expect(deleteAvatar).toHaveBeenCalledTimes(1);
  });
});
