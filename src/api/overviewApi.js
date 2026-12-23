import { apiClient } from './apiClient';

/**
 * `GET /api/tasks/overview/` — one request with everything the Overview page
 * needs: today's tasks, upcoming tasks, overdue tasks and the weekly progress
 * counters. See Need_api.md section 2.
 */
export const getOverview = (params = {}) =>
  apiClient.get('/tasks/overview/', { params }).then((response) => response.data);
