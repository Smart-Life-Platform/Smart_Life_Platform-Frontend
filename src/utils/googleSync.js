import { getGoogleCalendarStatus, syncGoogleCalendarIfConnected } from '../api/googleCalendarApi';
import { requestGoogleCalendarConnect } from './googleCalendarConnect';

const needsReconnect = (status) =>
  !status?.connected
  || Boolean(status?.requires_reauthorization)
  || (Boolean(status?.connection) && status.connection.is_active === false);

/**
 * Fire-and-forget Google Calendar sync for background flows (board entry,
 * task/event saves, status changes).
 *
 * - Never throws and never blocks the caller's UI path.
 * - When the connection is missing or expired, reopens the connect prompt.
 * - `onSynced` runs only after a successful sync (e.g. to reload tasks).
 * - `onError` is optional, for callers that still want to surface a message.
 */
export async function syncGoogleCalendarInBackground({ onSynced, onError } = {}) {
  try {
    const status = await getGoogleCalendarStatus();
    if (needsReconnect(status)) {
      requestGoogleCalendarConnect();
      return false;
    }
    const synced = await syncGoogleCalendarIfConnected();
    if (synced) {
      onSynced?.();
      return true;
    }
    return false;
  } catch (syncError) {
    // The sync itself failed — check whether the cause is a dead connection
    // (missing tokens, revoked grant) and prompt a reconnect when it is.
    try {
      const status = await getGoogleCalendarStatus();
      if (needsReconnect(status)) requestGoogleCalendarConnect();
    } catch {
      // Status check failed too — nothing more we can do silently.
    }
    onError?.(syncError);
    return false;
  }
}
