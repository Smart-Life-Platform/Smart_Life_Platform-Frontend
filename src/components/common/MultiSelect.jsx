import { useEffect, useRef, useState } from 'react';
import { UilTimes } from '@iconscout/react-unicons';

/**
 * Multi-select dropdown with tag display for selected values.
 * The 'none' value is mutually exclusive: selecting it clears all other selections.
 */
export default function MultiSelect({
  value = [],
  options = [],
  onChange,
  placeholder = 'Select',
  ariaLabel,
  className = '',
  panelClassName = '',
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  useEffect(() => {
    if (!open) return undefined;
    function onPointerDown(event) {
      if (ref.current && !ref.current.contains(event.target)) setOpen(false);
    }
    function onKeyDown(event) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      };
  }, [open]);

  const selectedSet = new Set(value);
  const hasSelection = value.length > 0;

  function toggleOption(optionValue) {
    if (optionValue === 'none') {
      onChange([]);
      return;
    }
    const next = new Set(selectedSet);
    if (next.has(optionValue)) {
      next.delete(optionValue);
    } else {
      next.add(optionValue);
    }
    onChange(Array.from(next));
  }

  function removeTag(optionValue) {
    const next = new Set(selectedSet);
    next.delete(optionValue);
    onChange(Array.from(next));
  }

  const selectedLabels = options
    .filter((option) => selectedSet.has(option.value))
    .map((option) => option.label);

  return (
    <div className={`multiselect ${className}`.trim()} ref={ref}>
      <button
        type="button"
        className="multiselect-trigger"
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={disabled}
      >
        <div className="multiselect-tags">
          {hasSelection ? (
            selectedLabels.map((label, index) => (
              <span key={label} className="multiselect-tag">
                {label}
                <button
                  type="button"
                  className="multiselect-tag-remove"
                  aria-label={`Remove ${label}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    removeTag(value[index]);
                  }}
                >
                  <UilTimes size="12" />
                </button>
              </span>
            ))
          ) : (
            <span className="multiselect-placeholder">{placeholder}</span>
          )}
        </div>
        <span className="multiselect-chevron" aria-hidden="true">⌄</span>
      </button>

      {open && (
        <div className={`multiselect-panel ${panelClassName}`.trim()} role="listbox">
          {options.map((option) => {
            const isSelected = selectedSet.has(option.value);
            return (
              <button
                type="button"
                key={option.value}
                role="option"
                aria-selected={isSelected}
                className={`multiselect-option${isSelected ? ' is-selected' : ''}`}
                onClick={() => toggleOption(option.value)}
              >
                <span className="multiselect-option-check" aria-hidden="true">
                  {isSelected && '✓'}
                </span>
                {option.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
