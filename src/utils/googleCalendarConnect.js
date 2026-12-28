/**
 * Custom event used by pages that require a Google Calendar connection
 * (Google board, calendar view) to ask ConnectCalendarPrompt to reopen.
 */
export const GOOGLE_CALENDAR_CONNECT_EVENT = 'avenor:connect-google-calendar';

export const requestGoogleCalendarConnect = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(GOOGLE_CALENDAR_CONNECT_EVENT));
  }
};
