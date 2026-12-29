import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UilCalendarAlt, UilClipboardAlt, UilLayerGroup, UilSearch, UilTagAlt, UilTimes } from '@iconscout/react-unicons';
import { globalSearch } from '../../api/searchApi';
import { useTaskContext } from '../../context/TaskContext';

const DEBOUNCE_MS = 300;
const SECTION_LIMIT = 5;

const SECTIONS = [
  { key: 'boards', label: 'Boards', Icon: UilLayerGroup, target: '/kanban' },
  { key: 'tasks', label: 'Tasks', Icon: UilClipboardAlt, target: '/kanban' },
  { key: 'events', label: 'Events', Icon: UilCalendarAlt, target: '/planner?view=calendar' },
  { key: 'categories', label: 'Categories', Icon: UilTagAlt, target: '/kanban' },
];

const titleOf = (item) => item?.title || item?.name || '';

export default function GlobalSearch() {
  const navigate = useNavigate();
  const { boards, setActiveBoard } = useTaskContext();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const wrapRef = useRef(null);
  const requestId = useRef(0);

  const trimmed = query.trim();

  // Debounced search: only the last request after the user stops typing wins.
  useEffect(() => {
    const id = ++requestId.current;
    if (trimmed.length < 2) {
      setResults(null);
      setLoading(false);
      setOpen(false);
      setActiveIndex(-1);
      return undefined;
    }

    setOpen(true);
    setActiveIndex(-1);
    setResults(null);
    setLoading(true);
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const data = await globalSearch(trimmed);
        if (cancelled || id !== requestId.current) return;
        setResults(data);
      } catch {
        if (cancelled || id !== requestId.current) return;
        setResults({ boards: [], tasks: [], events: [], categories: [] });
      } finally {
        if (!cancelled && id === requestId.current) setLoading(false);
      }
    }, DEBOUNCE_MS);

    return () => { cancelled = true; clearTimeout(timer); };
  }, [trimmed]);

  // Close the dropdown on outside click.
  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  const sections = useMemo(() => SECTIONS.map((section) => ({
    ...section,
    items: (results?.[section.key] || []).slice(0, SECTION_LIMIT),
    total: (results?.[section.key] || []).length,
  })), [results]);

  const flatItems = useMemo(
    () => sections.flatMap((section) => section.items.map((item) => ({ section, item }))),
    [sections]
  );

  const hasResults = flatItems.length > 0;

  function close() {
    setOpen(false);
    setActiveIndex(-1);
  }

  function goToSection(section) {
    close();
    navigate(section.target);
  }

  function openResult({ section, item }) {
    close();
    setQuery('');

    if (section.key === 'boards') {
      const board = boards.find((candidate) => String(candidate.id) === String(item.id));
      if (board) setActiveBoard(board);
      navigate('/kanban');
      return;
    }
    if (section.key === 'tasks') {
      navigate(`/kanban?task=${item.id}`);
      return;
    }
    if (section.key === 'events') {
      navigate(`/planner?view=calendar&event=${item.id}`);
      return;
    }
    navigate('/kanban');
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      close();
      return;
    }
    if (!open || !flatItems.length) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((current) => (current + 1) % flatItems.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((current) => (current - 1 + flatItems.length) % flatItems.length);
    } else if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault();
      openResult(flatItems[activeIndex]);
    }
  }

  return (
    <div className="global-search-wrap" ref={wrapRef}>
      <div className="global-search">
        <UilSearch size="16" />
        <input
          type="text"
          placeholder="Search anything..."
          aria-label="Search anything"
          role="combobox"
          aria-expanded={open}
          aria-controls="global-search-results"
          value={query}
          maxLength={100}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => { if (trimmed.length >= 2) setOpen(true); }}
        />
        {query && (
          <button type="button" className="global-search-clear" aria-label="Clear search" onClick={() => setQuery('')}>
            <UilTimes size="14" />
          </button>
        )}
      </div>

      {open && trimmed && (
        <div className="global-search-dropdown" id="global-search-results" role="listbox">
          {loading && !results && <p className="global-search-status">Searching…</p>}

          {!loading && results && !hasResults && (
            <p className="global-search-status">No results found.</p>
          )}

          {hasResults && sections.map((section) => section.items.length > 0 && (
            <div className="global-search-group" key={section.key}>
              <div className="global-search-group-label">{section.label}</div>
              {section.items.map((item) => {
                const index = flatItems.findIndex((entry) => entry.item === item && entry.section.key === section.key);
                return (
                  <button
                    type="button"
                    role="option"
                    aria-selected={index === activeIndex}
                    className={`global-search-item${index === activeIndex ? ' active' : ''}`}
                    key={`${section.key}-${item.id}`}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => openResult({ section, item })}
                  >
                    <span className="global-search-item-icon"><section.Icon size="15" /></span>
                    <span className="global-search-item-title">{titleOf(item)}</span>
                  </button>
                );
              })}
              {section.total > SECTION_LIMIT && (
                <button type="button" className="global-search-more" onClick={() => goToSection(section)}>
                  View all {section.label.toLowerCase()} results
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
