/**
 * Task completion is defined by `board_statuses.is_completed`, never by the
 * status name — boards may name their final column "Done", "Resolved" or
 * "Archived". The name check remains only as a fallback for legacy statuses
 * that predate the flag.
 */
export function statusIsCompleted(status) {
  if (!status) return false;
  if (status.is_completed !== undefined && status.is_completed !== null) {
    return Boolean(status.is_completed);
  }
  return ['done', 'completed', 'resolved', 'archived'].includes(
    String(status.name || '').trim().toLowerCase()
  );
}

const statusIdOf = (task) => task?.status_id ?? task?.status?.id ?? task?.status;

export function taskStatus(task, statuses = []) {
  const statusId = statusIdOf(task);
  return (
    (task?.status && typeof task.status === 'object' ? task.status : null) ||
    statuses.find((item) => String(item.id) === String(statusId)) ||
    null
  );
}

export function taskIsCompleted(task, statuses = []) {
  const status = taskStatus(task, statuses);
  if (status && status.is_completed !== undefined && status.is_completed !== null) {
    return Boolean(status.is_completed);
  }
  const name =
    status?.name ||
    task?.status_name ||
    (typeof task?.status === 'string' ? task.status : '') ||
    '';
  return ['done', 'completed'].includes(name.trim().toLowerCase());
}
