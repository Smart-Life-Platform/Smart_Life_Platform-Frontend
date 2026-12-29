import { apiClient } from './apiClient';

const listOf = (data) => (Array.isArray(data) ? data : data?.results || []);

/**
 * Global search (`GET /api/search?q=`).
 *
 * Returns boards, tasks, events and categories matching the query. Every section
 * is optional in the payload, so each one is normalized to a list.
 */
export const globalSearch = async (query) => {
  const response = await apiClient.get('/search', { params: { q: query } });
  const data = response.data || {};
  return {
    boards: listOf(data.boards),
    tasks: listOf(data.tasks),
    events: listOf(data.events),
    categories: listOf(data.categories),
  };
};
