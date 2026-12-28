import { apiClient } from './apiClient';

const listOf = (data) => (Array.isArray(data) ? data : data?.results || []);

/** `GET /api/tasks/recurring-rules/?task_id=` */
export const getRecurringRules = async (taskId) =>
  listOf((await apiClient.get('/tasks/recurring-rules/', { params: { task_id: taskId } })).data);

/** `GET /api/tasks/recurring-rules/{id}/` */
export const getRecurringRule = async (id) =>
  (await apiClient.get(`/tasks/recurring-rules/${id}/`)).data;

/**
 * `POST /api/tasks/recurring-rules/`
 * {
 *   task_id, recurrence_type: 'daily' | 'weekly' | 'monthly' | 'custom',
 *   interval_value, weekdays: [1..7] (1 = Monday), start_date, end_date
 * }
 */
export const createRecurringRule = async (payload) => (await apiClient.post('/tasks/recurring-rules/', payload)).data;

export const updateRecurringRule = async (id, payload) =>
  (await apiClient.patch(`/tasks/recurring-rules/${id}/`, payload)).data;

export const deleteRecurringRule = async (id) => {
  await apiClient.delete(`/tasks/recurring-rules/${id}/`);
};

/** First usable rule from a list response — prefers an active one. */
const pickRule = (rules) => {
  const list = listOf(rules);
  return list.find((rule) => rule?.is_active !== false) || list[0] || null;
};

const ruleTaskId = (rule) => rule?.task_id ?? rule?.task ?? null;

// In-flight request dedupe: React StrictMode and quick task switching fire the
// same lookup twice; share one promise per rule/task instead of hitting the API
// twice. Entries are removed once settled, so later opens always refetch.
const inflightRuleRequests = new Map();

/**
 * Loads the recurring rule attached to a task exactly once per in-flight
 * request. Tries `ruleId` first (occurrences link to the template's rule via
 * `recurrence_rule_id`), then falls back to the task filter.
 */
export const fetchTaskRecurringRule = (taskId, ruleId) => {
  const key = ruleId ? `rule:${ruleId}` : `task:${taskId}`;
  if (!inflightRuleRequests.has(key)) {
    const promise = (async () => {
      if (ruleId) {
        const rule = await getRecurringRule(ruleId).catch(() => null);
        if (rule) return rule;
      }
      if (taskId) {
        const rules = await getRecurringRules(taskId).catch(() => []);
        const list = Array.isArray(rules) ? rules : [];
        return list.find((item) => item?.is_active !== false) || list[0] || null;
      }
      return null;
    })().finally(() => inflightRuleRequests.delete(key));
    inflightRuleRequests.set(key, promise);
  }
  return inflightRuleRequests.get(key);
};

const WEEKDAY_LABELS = { 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat', 7: 'Sun' };
const TYPE_LABELS = { daily: 'day', weekly: 'week', monthly: 'month', custom: 'custom interval' };

/** Human-readable summary of a recurring rule, e.g. "Every 2 weeks on Mon, Wed". */
export const describeRecurringRule = (rule) => {
  if (!rule) return '';
  const interval = rule.interval_value || 1;
  const unit = TYPE_LABELS[rule.recurrence_type] || 'day';
  const every = interval > 1 ? `Every ${interval} ${unit}s` : `Every ${unit}`;
  const days = Array.isArray(rule.weekdays) && rule.weekdays.length
    ? ` on ${rule.weekdays.map((day) => WEEKDAY_LABELS[day] || day).join(', ')}`
    : '';
  return `${every}${days}`;
};

/**
 * Creates, updates or removes the recurring rule attached to a task.
 * `rule` is null/undefined → any existing rule is deleted (repeat turned off).
 * `ruleId` locates a rule that is not listed under `taskId` — recurring
 * occurrences link to their template's rule via `recurrence_rule_id`, so the
 * rule must be fetched by id in that case.
 * Rule shape: { recurrence_type, interval_value, weekdays?, start_date }.
 */
export const syncRecurringRule = async (taskId, rule, ruleId) => {
  if (!taskId && !ruleId) return;

  let existing = null;
  let resolvedById = false;
  if (ruleId) {
    existing = await getRecurringRule(ruleId).catch(() => null);
    resolvedById = Boolean(existing);
  }
  if (!existing && taskId) {
    existing = pickRule(await getRecurringRules(taskId).catch(() => []));
  }

  if (!rule) {
    // A rule resolved through `ruleId` may belong to the template task while
    // `taskId` is an occurrence — only delete rules owned by this task.
    const ownsRule = !resolvedById
      || !existing
      || String(ruleTaskId(existing) ?? taskId) === String(taskId);
    if (existing?.id && ownsRule) await deleteRecurringRule(existing.id);
    return;
  }

  const schedule = {
    recurrence_type: rule.recurrence_type,
    interval_value: rule.interval_value || 1,
    start_date: rule.start_date,
    // Re-assert the rule when the user keeps "Repeat task" on — a paused series
    // must come back active instead of staying silently disabled.
    is_active: true,
    // Pass weekdays through whenever the client sent the field (an empty array
    // is meaningful for weekly rules and must not be dropped).
    ...(Array.isArray(rule.weekdays) ? { weekdays: rule.weekdays } : {}),
  };

  if (existing?.id) {
    // Never send the task relation on update — retargeting a template's rule
    // to an occurrence (or vice versa) would corrupt the series.
    await updateRecurringRule(existing.id, schedule);
  } else if (taskId) {
    // API variants name the task relation differently (`task_id` vs `task`);
    // send both — each backend reads its own field and ignores the other.
    await createRecurringRule({ task_id: taskId, task: taskId, ...schedule });
  }
};
