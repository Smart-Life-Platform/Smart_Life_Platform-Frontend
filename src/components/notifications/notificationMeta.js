import {
  UilBell,
  UilCalendarAlt,
  UilCheckCircle,
  UilClock,
  UilComment,
  UilEnvelope,
  UilExclamationCircle,
  UilUserPlus,
} from '@iconscout/react-unicons';

/** Maps backend notification `type` values to UI label + icon (EVENT+NOTIFY_front.md). */
export const TYPE_META = {
  task_reminder: { icon: UilClock, label: 'Task Board', path: '/kanban' },
  event_reminder: { icon: UilCalendarAlt, label: 'Calendar', path: '/planner?view=calendar' },
  task_assigned: { icon: UilUserPlus, label: 'Task Board', path: '/kanban' },
  task_completed: { icon: UilCheckCircle, label: 'Task Board', path: '/kanban' },
  task_overdue: { icon: UilExclamationCircle, label: 'Task Board', path: '/kanban' },
  comment_added: { icon: UilComment, label: 'Task Board', path: '/kanban' },
  board_invitation: { icon: UilEnvelope, label: 'Task Board', path: '/kanban' },
};

export function metaFor(type) {
  return TYPE_META[type] || { icon: UilBell, label: 'Notification', path: '/notifications' };
}

export function timeAgo(value) {
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return '';
  const minutes = Math.max(0, Math.round((Date.now() - then) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes === 1) return '1 min ago';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours === 1) return '1 hour ago';
  if (hours < 24) return `${hours} hours ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return '1 day ago';
  if (days < 7) return `${days} days ago`;
  return new Date(value).toLocaleDateString();
}

function startOfDay(date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

/** Groups notifications into Today / Yesterday / date sections, with unread items first. */
export function groupNotificationsByDay(items) {
  const today = startOfDay(new Date());
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  const groups = new Map();
  for (const item of items) {
    const stamp = item.created_at || item.notify_at;
    const day = startOfDay(new Date(stamp));
    let label;
    if (Number.isNaN(day.getTime())) label = 'Earlier';
    else if (day.getTime() === today.getTime()) label = 'Today';
    else if (day.getTime() === yesterday.getTime()) label = 'Yesterday';
    else {
      label = day.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    }
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(item);
  }
  return [...groups.entries()].map(([label, entries]) => ({
    label,
    items: entries
      .map((item, index) => ({ item, index }))
      .sort((first, second) =>
        Number(Boolean(first.item.is_read)) - Number(Boolean(second.item.is_read))
        || first.index - second.index
      )
      .map(({ item }) => item),
  }));
}
