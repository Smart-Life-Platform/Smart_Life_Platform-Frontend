import { supabase } from '../lib/supabase';
import { fetchProfile } from './settingsApi';

export const MIN_PASSWORD_LENGTH = 12;

/** Checks the current password first, then sets the new one. */
export async function changePassword({ email, currentPassword, newPassword }) {
  const { error: verifyError } = await supabase.auth.signInWithPassword({ email, password: currentPassword });
  if (verifyError) throw new Error('Current password is incorrect.');

  const { data, error } = await supabase.auth.updateUser({
    password: newPassword,
    data: { password_changed_at: new Date().toISOString() },
  });
  if (error) throw error;
  return data.user;
}

/** Signs every device out except the one that is making the request. */
export async function signOutOtherSessions() {
  const { error } = await supabase.auth.signOut({ scope: 'others' });
  if (error) throw error;
}

/** Builds a JSON copy of the user's account data and downloads it in the browser. */
export async function exportMyData(user) {
  const profile = await fetchProfile(user.id);
  const meta = user.user_metadata || {};
  const payload = {
    exportedAt: new Date().toISOString(),
    account: {
      id: user.id,
      email: user.email,
      name: meta.name || meta.full_name || '',
      phone: meta.phone_number || '',
      location: meta.location || '',
      createdAt: user.created_at,
    },
    profile,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'avenor-data-export.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function deleteAccount() {
  throw new Error('Account deletion is not connected to the backend yet.');
}