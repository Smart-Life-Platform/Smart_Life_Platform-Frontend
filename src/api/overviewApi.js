import { apiClient } from './apiClient';

/**
 * `GET /api/overview/` — one request with everything the Overview page
 * needs: today's tasks, upcoming tasks, overdue tasks and the weekly progress
 * counters. See Need_api.md section 1.
 *
 * `days_ahead` covers the page's two-month "upcoming" window and `timezone`
 * keeps "today" correct for the user's locale instead of the server default.
 */
export const getOverview = (params = {}) =>
  apiClient.get('/overview/', {
    params: {
      days_ahead: 62,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      ...params,
    },
  }).then((response) => response.data);
