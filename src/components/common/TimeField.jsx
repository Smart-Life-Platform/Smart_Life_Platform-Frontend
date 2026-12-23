import { useEffect, useRef, useState } from 'react';
import { UilClock } from '@iconscout/react-unicons';

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const MINUTES = Array.from({ length: 12 }, (_, slot) => slot * 5);
const DEFAULT_TIME = '09:00';

const partsOf = (value) => {
  const [hour, minute] = (value || DEFAULT_TIME).split(':').map(Number);
  return {
    hour: Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : 9,
    minute: Number.isInteger(minute) && minute >= 0 && minute <= 59 ? minute : 0,
  };
};

const formatTime = ({ hour, minute }) => `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

export default function TimeField({ value, onChange, ariaLabel, clearable = false }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => partsOf(value));
  const rootRef = useRef(null);
  const hoursRef = useRef(null);
  const minutesRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const scrollToSelection = (container, index) => {
      if (container) container.scrollTop = Math.max(0, index * 36 - (container.clientHeight - 36) / 2);
    };
    scrollToSelection(hoursRef.current, draft.hour);
    scrollToSelection(minutesRef.current, Math.floor(draft.minute / 5));
  }, [open, draft.hour, draft.minute]);

  const openPicker = () => {
    setDraft(partsOf(value));
    setOpen(true);
  };

  const choose = (nextDraft) => {
    setDraft(nextDraft);
    onChange(formatTime(nextDraft));
  };

  return (
    <div className="time-field" ref={rootRef}>
      <button
        type="button"
        className={`time-field-trigger${value ? '' : ' is-placeholder'}`}
        onClick={() => (open ? setOpen(false) : openPicker())}
        aria-label={value ? `${ariaLabel}: ${value}` : `${ariaLabel}: choose time`}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <span>{value || 'Select time'}</span>
        <UilClock size="18" aria-hidden="true" />
      </button>

      {open && (
        <div className="time-field-panel" role="dialog" aria-label={`Choose ${ariaLabel.toLowerCase()}`}>
          <div className="time-field-columns">
            <div className="time-field-column">
              <span className="time-field-column-label">Hour</span>
              <div className="time-field-options" role="listbox" aria-label="Hour" ref={hoursRef}>
                {HOURS.map((hour) => (
                  <button
                    type="button"
                    role="option"
                    aria-selected={value ? draft.hour === hour : false}
                    className={`time-field-option${value && draft.hour === hour ? ' is-selected' : ''}`}
                    key={hour}
                    onClick={() => choose({ ...draft, hour })}
                  >
                    {String(hour).padStart(2, '0')}
                  </button>
                ))}
              </div>
            </div>
            <div className="time-field-column">
              <span className="time-field-column-label">Minute</span>
              <div className="time-field-options" role="listbox" aria-label="Minute" ref={minutesRef}>
                {MINUTES.map((minute) => (
                  <button
                    type="button"
                    role="option"
                    aria-selected={value ? draft.minute === minute : false}
                    className={`time-field-option${value && draft.minute === minute ? ' is-selected' : ''}`}
                    key={minute}
                    onClick={() => choose({ ...draft, minute })}
                  >
                    {String(minute).padStart(2, '0')}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <footer className="time-field-actions">
            {clearable && value && (
              <button type="button" className="time-field-clear" onClick={() => { onChange(''); setOpen(false); }}>
                Clear
              </button>
            )}
            <button type="button" className="time-field-done" onClick={() => setOpen(false)}>Done</button>
          </footer>
        </div>
      )}
    </div>
  );
}
