import { createContext, useContext } from 'react';
import useNotifications from '../hooks/useNotifications';

const NotificationsContext = createContext(null);

/** One Realtime subscription and list for the whole workspace shell. */
export function NotificationsProvider({ children }) {
  const value = useNotifications();
  return (
    <NotificationsContext.Provider value={value}>
      {children}
    </NotificationsContext.Provider>
  );
}

export function useNotificationsContext() {
  const value = useContext(NotificationsContext);
  if (!value) {
    throw new Error('useNotificationsContext must be used within NotificationsProvider');
  }
  return value;
}
