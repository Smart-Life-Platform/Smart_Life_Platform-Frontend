import { useCallback, useEffect, useRef, useState } from 'react';
import { UilPlus, UilTimes, UilCheckSquare, UilSquareFull } from '@iconscout/react-unicons';
import Dropdown from '../common/Dropdown';
import MultiSelect from '../common/MultiSelect';
import DateField from '../common/DateField';
import TimeField from '../common/TimeField';
import { priorityName } from '../../utils/priority';
import { getSubtasks, updateSubtask, deleteSubtask } from '../../api/subtasksApi';
import { getRecurringRule, getRecurringRules } from '../../api/recurringApi';
import repeatIcon from '../../assets/icons/repeat.svg';

const relationId = (value) => {
  if (Array.isArray(value)) return relationId(value[0]);
  if (value && typeof value === 'object') return relationId(value.id);
  if (value === '' || value === null || value === undefined) return '';
  const id = Number(value);
  return Number.isInteger(id) ? id : '';
};

/**
 * Assignee ids are user ids, and those are UUIDs in this API — unlike status and
 * category ids they must not be coerced to a number.
 */
const assigneeKey = (value) => {
  if (Array.isArray(value)) return assigneeKey(value[0]);
  if (value && typeof value === 'object') return assigneeKey(value.id);
  if (value === '' || value === null || value === undefined) return '';
  return String(value);
};

/** Recurring-rule ids are plain integers; tolerate nested/array shapes. */
const ruleIdOf = (value) => {
  if (Array.isArray(value)) return ruleIdOf(value[0]);
  if (value && typeof value === 'object') return ruleIdOf(value.id);
  if (value === '' || value === null || value === undefined) return null;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const taskAssignee = (task) => {
  if (!task) return '';
  // An explicit `assignee_id: null` means unassigned, even if a stale nested object survived.
  if (Object.prototype.hasOwnProperty.call(task, 'assignee_id') && task.assignee_id !== undefined) return task.assignee_id;
  return task.assignee?.id ?? task.assignee ?? '';
};

const PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];

const REMINDERS = [
  { value: 'at_time', label: 'At time of due date' },
  { value: '15m', label: '15 minutes before' },
  { value: '10m', label: '10 minutes before' },
  { value: '1h', label: '1 hour before' },
  { value: '1d', label: '1 day before' },
];

const RECURRENCE_TYPES = [
  { value: 'daily', label: 'Every day' },
  { value: 'weekly', label: 'Every week' },
  { value: 'monthly', label: 'Every month' },
];

const WEEKDAYS = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 7, label: 'Sun' },
];

export default function TaskForm({ date, task, statuses = [], categories = [], assignees = [], boardName, onClose, onSubmit }) {
  const [form, setForm] = useState({
    title: task?.title || '',
    description: task?.description || '',
    due_date: task?.due_date || date || '',
    due_time: task?.due_time?.slice(0, 5) || '09:00',
    priority: priorityName(task?.priority) || 'medium',
    status_id: relationId(task?.status_id ?? task?.status?.id ?? task?.status ?? statuses[0]?.id),
    category_id: relationId(task?.category_id ?? task?.category?.id ?? task?.category),
    assignee_id: assigneeKey(taskAssignee(task)),
    reminders: Array.isArray(task?.reminders) ? task.reminders : ['15m'],
  });

  const [repeatEnabled, setRepeatEnabled] = useState(false);
  const [repeatType, setRepeatType] = useState('weekly');
  const [repeatInterval, setRepeatInterval] = useState(1);
  const [repeatWeekdays, setRepeatWeekdays] = useState([1, 2, 3, 4, 5]);
  // Id of the rule loaded for this task — lets save update/delete it even when
  // the task is a recurring occurrence whose rule lives on the template task.
  const [repeatRuleId, setRepeatRuleId] = useState(null);

  // Existing saved subtasks (edit mode) — stored with {id, title, is_done}
  const [existingSubtasks, setExistingSubtasks] = useState([]);
  // New subtasks to be created on save — plain strings
  const [newSubtasks, setNewSubtasks] = useState([]);
  const [checklistDraft, setChecklistDraft] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [toggling, setToggling] = useState(new Set());
  const submissionPending = useRef(false);
  // A placeholder { status_id } (column pre-select) is not an existing task.
  const isEditing = Boolean(task?.id);

  // Load existing subtasks when editing
  const loadExisting = useCallback(async () => {
    if (!task?.id) return;
    try {
      const data = await getSubtasks(task.id);
      setExistingSubtasks(data);
    } catch {
      // Fall back to embedded subtasks if API fails
      if (Array.isArray(task?.subtasks)) {
        setExistingSubtasks(task.subtasks.map((s) =>
          typeof s === 'string' ? { title: s, is_done: false } : s
        ));
      }
    }
  }, [task?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const taskSubtasks = task?.subtasks;

  useEffect(() => {
    if (isEditing) {
      // Show embedded data immediately while API loads
      if (Array.isArray(taskSubtasks) && taskSubtasks.length > 0) {
        setExistingSubtasks(taskSubtasks.map((s) =>
          typeof s === 'string' ? { title: s, is_done: false } : s
        ));
      }
      loadExisting();
    }
  }, [isEditing, loadExisting, taskSubtasks]);

  // Prefill the repeat section from the task's existing recurring rule (edit mode).
  // Occurrence tasks don't own a rule — they link to the template's rule through
  // `recurrence_rule_id`, so fetch by id first and fall back to the task filter
  // when the direct lookup fails or returns nothing.
  useEffect(() => {
    if (!task?.id) return;
    let cancelled = false;
    const linkedRuleId = ruleIdOf(task.recurrence_rule_id ?? task.recurrence_rule?.id ?? task.recurrence_rule);
    const applyRule = (rule) => {
      if (cancelled || !rule) return;
      setRepeatRuleId(rule.id ?? linkedRuleId);
      setRepeatEnabled(true);
      if (rule.recurrence_type) setRepeatType(rule.recurrence_type);
      if (rule.interval_value) setRepeatInterval(rule.interval_value);
      if (Array.isArray(rule.weekdays) && rule.weekdays.length) {
        setRepeatWeekdays(rule.weekdays);
      }
    };

    (async () => {
      let rule = null;
      if (linkedRuleId) {
        rule = await getRecurringRule(linkedRuleId).catch(() => null);
      }
      if (!rule) {
        const rules = await getRecurringRules(task.id).catch(() => []);
        const list = Array.isArray(rules) ? rules : [];
        rule = list.find((item) => item?.is_active !== false) || list[0] || null;
      }
      applyRule(rule);
    })();

    return () => { cancelled = true; };
  }, [task?.id, task?.recurrence_rule_id, task?.recurrence_rule]);

  function setField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function addChecklistItem() {
    const title = checklistDraft.trim();
    if (!title) return;
    setNewSubtasks((current) => [...current, title]);
    setChecklistDraft('');
  }

  /** Toggle an already-saved subtask's is_done state directly via API. */
  async function toggleExisting(subtask) {
    if (!subtask.id || toggling.has(subtask.id)) return;
    const next = !subtask.is_done;
    setExistingSubtasks((current) =>
      current.map((s) => (s.id === subtask.id ? { ...s, is_done: next } : s))
    );
    setToggling((current) => new Set([...current, subtask.id]));
    try {
      await updateSubtask(subtask.id, { is_done: next });
    } catch {
      // Revert
      setExistingSubtasks((current) =>
        current.map((s) => (s.id === subtask.id ? { ...s, is_done: !next } : s))
      );
    } finally {
      setToggling((current) => {
        const updated = new Set(current);
        updated.delete(subtask.id);
        return updated;
      });
    }
  }

  /** Delete an already-saved subtask. */
  async function removeExisting(subtask) {
    setExistingSubtasks((current) => current.filter((s) => s.id !== subtask.id));
    try {
      if (subtask.id) await deleteSubtask(subtask.id);
    } catch {
      setExistingSubtasks((current) => [...current, subtask]);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (submissionPending.current) return;
    setError('');
    if (!form.title.trim()) {
      setError('Enter a task title.');
      return;
    }

    submissionPending.current = true;
    setSubmitting(true);
    try {
      // Only pass NEW (unsaved) subtask titles — existing ones are already saved/updated
      const submitData = {
        ...form,
        title: form.title.trim(),
        assignee_id: form.assignee_id === '' ? null : form.assignee_id,
        category_id: form.category_id === '' ? null : form.category_id,
        due_date: form.due_date || null,
        subtasks: newSubtasks,
      };

      // Recurring rules live on their own endpoint — pages sync them after the
      // task is saved. null means "no repetition" (removes an existing rule).
      submitData.recurrence_rule = repeatEnabled
        ? {
            recurrence_type: repeatType,
            interval_value: repeatInterval,
            weekdays: repeatType === 'weekly' ? repeatWeekdays : undefined,
            start_date: form.due_date || new Date().toISOString().split('T')[0],
          }
        : null;
      submitData.recurrence_rule_id = repeatRuleId;

      await onSubmit(submitData);
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      submissionPending.current = false;
      setSubmitting(false);
    }
  }

  const statusOptions = statuses.map((status) => ({ value: status.id, label: status.name }));
  const categoryOptions = [
    { value: '', label: 'No category' },
    ...categories.map((category) => ({ value: category.id, label: category.name })),
  ];
  const assigneeOptions = [
    { value: '', label: 'Unassigned' },
    ...assignees.map((member) => ({ value: member.id, label: member.name })),
  ];

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <form className="task-modal task-dialog" onSubmit={submit}>
        <div className="task-dialog-mobile-handle" aria-hidden="true" />
        <header className="task-dialog-head">
          <div>
            <h2>{isEditing ? 'Edit task' : 'Create new task'}</h2>
            <p>Add the details. Keep your next step clear.</p>
            {boardName && <p className="task-dialog-board">Board · {boardName}</p>}
          </div>
          <button type="button" className="close-button" aria-label="Close" onClick={onClose}><UilTimes size="18" /></button>
        </header>

        <label className="field">
          Task title
          <input autoFocus value={form.title} onChange={(event) => setField('title', event.target.value)} placeholder="Task title" />
        </label>

        <label className="field">
          Description
          <textarea rows="3" value={form.description} onChange={(event) => setField('description', event.target.value)} placeholder="Add a description" />
        </label>

        <div className="field-grid">
          <div className="field">
            <span className="field-label">Category</span>
            <Dropdown value={form.category_id} options={categoryOptions} onChange={(value) => setField('category_id', value)} ariaLabel="Category" />
          </div>
          <div className="field">
            <span className="field-label">Status</span>
            <Dropdown value={form.status_id} options={statusOptions} onChange={(value) => setField('status_id', value)} ariaLabel="Status" placeholder="Select status" />
          </div>

          <div className="field">
            <span className="field-label">Priority</span>
            <Dropdown value={form.priority} options={PRIORITIES} onChange={(value) => setField('priority', value)} ariaLabel="Priority" />
          </div>
          <div className="field">
            <span className="field-label">Due date</span>
            <div className="field-inline">
              <DateField value={form.due_date} onChange={(value) => setField('due_date', value)} />
              <TimeField value={form.due_time} onChange={(value) => setField('due_time', value)} ariaLabel="Due time" />
            </div>
          </div>

          <div className="field">
            <span className="field-label">Assignee</span>
            <Dropdown
              value={form.assignee_id}
              options={assigneeOptions}
              onChange={(value) => setField('assignee_id', value)}
              ariaLabel="Assignee"
            />
          </div>
          <div className="field">
            <span className="field-label">Reminders <span className="field-hint">(optional)</span></span>
            <MultiSelect value={form.reminders} options={REMINDERS} onChange={(value) => setField('reminders', value)} ariaLabel="Reminders" placeholder="Add reminders" />
          </div>

          <div className="field repeat-section" style={{ gridColumn: '1 / -1' }}>
            <div className="repeat-header">
              <div className="repeat-title-row">
                <img src={repeatIcon} alt="" className="repeat-icon" />
                <span className="repeat-title">Repeat task</span>
              </div>
              <span className="repeat-description">Set up automatic repetition for this task</span>
            </div>
            <button
              type="button"
              className={`repeat-toggle ${repeatEnabled ? 'repeat-toggle-on' : ''}`}
              onClick={() => setRepeatEnabled(!repeatEnabled)}
              aria-label={repeatEnabled ? 'Disable repeat' : 'Enable repeat'}
            >
              <span className="repeat-toggle-circle" />
            </button>
          </div>

          {repeatEnabled && (
            <div className="field repeat-options" style={{ gridColumn: '1 / -1' }}>
              <div className="repeat-labels-row">
                <div className="repeat-label-half">
                  <span className="repeat-label">Repeat</span>
                </div>
                <div className="repeat-label-half">
                  <span className="repeat-label">Repeat every</span>
                </div>
              </div>
              <div className="field-grid repeat-controls-grid">
                <Dropdown
                  value={repeatType}
                  options={RECURRENCE_TYPES}
                  onChange={setRepeatType}
                  ariaLabel="Repeat type"
                />
                <div className="repeat-interval">
                  <div className="repeat-interval-controls">
                    <input
                      type="number"
                      className="repeat-interval-value"
                      aria-label="Repeat interval"
                      min="1"
                      step="1"
                      value={repeatInterval}
                      onChange={(event) => {
                        const value = Number(event.target.value);
                        if (Number.isInteger(value) && value >= 1) setRepeatInterval(value);
                      }}
                    />
                    <button
                      type="button"
                      className="repeat-interval-btn"
                      aria-label="Decrease repeat interval"
                      onClick={() => setRepeatInterval(Math.max(1, repeatInterval - 1))}
                      disabled={repeatInterval <= 1}
                    >
                      −
                    </button>
                    <button
                      type="button"
                      className="repeat-interval-btn"
                      aria-label="Increase repeat interval"
                      onClick={() => setRepeatInterval(repeatInterval + 1)}
                    >
                      +
                    </button>
                  </div>
                  <span className="repeat-interval-unit">
                    {repeatType === 'daily' ? 'day' : repeatType === 'weekly' ? 'week' : 'month'}
                    {repeatInterval > 1 ? 's' : ''}
                  </span>
                </div>
              </div>
              {repeatType === 'weekly' && (
                <div className="repeat-weekdays-row">
                  <span className="repeat-label">Repeat on</span>
                  <div className="repeat-weekdays">
                    {WEEKDAYS.map((day) => (
                      <button
                        key={day.value}
                        type="button"
                        className={`repeat-weekday ${repeatWeekdays.includes(day.value) ? 'repeat-weekday-selected' : ''}`}
                        onClick={() => {
                          if (repeatWeekdays.includes(day.value)) {
                            setRepeatWeekdays(repeatWeekdays.filter((d) => d !== day.value));
                          } else {
                            setRepeatWeekdays([...repeatWeekdays, day.value]);
                          }
                        }}
                      >
                        {day.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="field" style={{ gridColumn: '1 / -1' }}>
            <span className="field-label">Subtasks<span className="field-hint">Checklist</span></span>

            {/* Existing subtasks (edit mode) — toggle done inline */}
            {isEditing && existingSubtasks.length > 0 && (
              <ul className="checklist checklist-existing">
                {existingSubtasks.map((subtask, index) => {
                  const isToggling = toggling.has(subtask.id);
                  return (
                    <li key={subtask.id ?? index} className={subtask.is_done ? 'checklist-done' : ''}>
                      <button
                        type="button"
                        className="checklist-toggle"
                        onClick={() => toggleExisting(subtask)}
                        disabled={isToggling}
                        title={isToggling ? 'Saving changes…' : subtask.is_done ? 'Mark as not done' : 'Mark as done'}
                        aria-label={subtask.is_done ? 'Mark as not done' : 'Mark as done'}
                      >
                        {isToggling ? (
                          <span className="subtask-spinner" aria-hidden="true" />
                        ) : subtask.is_done ? (
                          <UilCheckSquare size="15" />
                        ) : (
                          <UilSquareFull size="15" />
                        )}
                      </button>
                      <span className="checklist-title">{subtask.title}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${subtask.title}`}
                        onClick={() => removeExisting(subtask)}
                      >
                        ×
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* New unsaved subtasks */}
            {newSubtasks.length > 0 && (
              <ul className="checklist">
                {newSubtasks.map((item, index) => (
                  <li key={`new-${item}-${index}`}>
                    <span className="checklist-new-dot" aria-hidden="true" />
                    <span>{item}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${item}`}
                      onClick={() => setNewSubtasks((current) => current.filter((_, position) => position !== index))}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <input
              value={checklistDraft}
              onChange={(event) => setChecklistDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  addChecklistItem();
                }
              }}
              placeholder="Add checklist item"
              aria-label="Add checklist item"
            />
            <button type="button" className="ghost-link" onClick={addChecklistItem}>
              <UilPlus size="13" /> Add checklist item
            </button>
          </div>
        </div>

        {error && <p className="form-error">{error}</p>}

        <footer className="task-dialog-foot">
          <p>Use the title field to load an example task in this project.</p>
          <div className="task-dialog-actions">
            <button type="button" className="ghost-button" onClick={onClose}>Cancel</button>
            <button type="submit" className="primary-button" disabled={submitting}>
              {submitting ? 'Saving…' : isEditing ? 'Save changes' : 'Create task'}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
