import { apiClient } from './apiClient';

const listOf = (data) => (Array.isArray(data) ? data : data?.results || []);

/** `GET /api/tasks/recurring-rules/?task_id=` */
export const getRecurringRules = async (taskId) =>
  listOf((await apiClient.get('/tasks/recurring-rules/', { params: { task_id: taskId } })).data);

/**
 * `POST /api/tasks/recurring-rules/`
 * {
 *   task, recurrence_type: 'daily' | 'weekly' | 'monthly' | 'custom',
 *   interval_value, weekdays: [0..6] (0 = Monday), start_date, end_date
 * }
 */
export const createRecurringRule = async (payload) => (await apiClient.post('/tasks/recurring-rules/', payload)).data;

export const updateRecurringRule = async (id, payload) =>
  (await apiClient.patch(`/tasks/recurring-rules/${id}/`, payload)).data;

export const deleteRecurringRule = async (id) => {
  await apiClient.delete(`/tasks/recurring-rules/${id}/`);
};

/**
 * Creates, updates or removes the recurring rule attached to a task.
 * `rule` is null/undefined → any existing rule is deleted (repeat turned off).
 * Rule shape: { recurrence_type, interval_value, weekdays?, start_date }.
 */
export const syncRecurringRule = async (taskId, rule) => {
  if (!taskId) return;
  const rules = await getRecurringRules(taskId).catch(() => []);
  const existing = rules[0];

  if (!rule) {
    if (existing?.id) await deleteRecurringRule(existing.id);
    return;
  }

  const payload = {
    task: taskId,
    recurrence_type: rule.recurrence_type,
    interval_value: rule.interval_value || 1,
    start_date: rule.start_date,
    ...(rule.weekdays ? { weekdays: rule.weekdays } : {}),
  };

  if (existing?.id) {
    await updateRecurringRule(existing.id, payload);
  } else {
    await createRecurringRule(payload);
  }
};
