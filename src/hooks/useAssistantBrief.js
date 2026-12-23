import { useEffect, useState } from 'react';
import { getAssistantContext } from '../api/assistantApi';

const EMPTY = { insights: [], brief: null, updatedAt: null };

const listOf = (value) => (Array.isArray(value) ? value : []);

function toInsights(context) {
  const insights = [];
  const push = (kind, title, text, source) => {
    if (text) insights.push({ id: `${kind}-${insights.length}`, kind, title, text, source });
  };

  const overdue = context?.tasks?.overdue;
  if (overdue?.total > 0) {
    push('tasks', 'Overdue tasks', `${overdue.total} ${overdue.total === 1 ? 'task is' : 'tasks are'} past due.`, 'Tasks');
  }
  const today = context?.tasks?.today;
  if (today?.total > 0) {
    push('tasks', 'Today', `${today.completed} of ${today.total} tasks completed today.`, 'Tasks');
  }
  const upcoming = listOf(context?.events?.upcoming)[0];
  if (upcoming) {
    push('events', 'Up next', upcoming.title, 'Events');
  }
  const budget = context?.budget;
  if (budget && Number(budget.expense) > 0) {
    push('budget', 'Budget', `Spent ${budget.expense} of ${budget.income} this month.`, 'Budget');
  }
  return insights.slice(0, 4);
}

function toBrief(context) {
  if (!context?.tasks) return null;
  const weekLabel = (() => {
    try {
      return new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
    } catch {
      return null;
    }
  })();
  return {
    today: context.tasks.today || null,
    week: context.tasks.week || null,
    todayLabel: 'Today',
    weekLabel,
  };
}

/**
 * Loads the aggregated assistant snapshot (`GET /assistant/context/`) for the
 * insights rail and daily/weekly brief — one small request instead of pulling
 * every task into the page. Falls back to the empty state when the endpoint is
 * not available yet.
 */
export default function useAssistantBrief() {
  const [state, setState] = useState(EMPTY);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(() => getAssistantContext())
      .then((context) => {
        if (cancelled) return;
        setState({
          insights: toInsights(context),
          brief: toBrief(context),
          updatedAt: context?.generated_at || new Date().toISOString(),
        });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  return state;
}
