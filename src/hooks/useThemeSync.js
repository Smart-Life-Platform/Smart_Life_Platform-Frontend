import { useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { fetchProfile } from '../api/settingsApi';
import { applyTheme, hasLocalThemePreference } from '../utils/theme';

// Loads the saved theme of the signed-in user and applies it.
export default function useThemeSync() {
  const { user } = useAuth();
  const userId = user?.id;

  useEffect(() => {
    if (!userId || hasLocalThemePreference()) return undefined;
    let active = true;
    fetchProfile(userId)
      .then((profile) => {
        const savedTheme = typeof profile.theme === 'string' ? profile.theme.toLowerCase() : '';
        if (active && (savedTheme === 'light' || savedTheme === 'dark')) applyTheme(savedTheme);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [userId]);
}