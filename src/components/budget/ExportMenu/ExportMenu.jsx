import { useEffect, useRef, useState } from 'react';
import { UilDownloadAlt } from '@iconscout/react-unicons';
import { exportTransactions } from '../exportTransactions';
import '../../../styles/budget-export.css';

export default function ExportMenu({ records, categories, period }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const empty = records.length === 0;

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (root.current && !root.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const pick = (format) => {
    setOpen(false);
    exportTransactions(format, records, categories, period);
  };

  return (
    <div className="b-export" ref={root}>
      <button
        type="button"
        className="b-export__btn"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={empty}
        title={empty ? 'No transactions to export' : 'Export transactions'}
        onClick={() => setOpen((v) => !v)}
      >
        <UilDownloadAlt size="14" /> Export
      </button>
      {open && !empty && (
        <ul className="b-export__menu" role="menu">
          <li role="none"><button type="button" role="menuitem" onClick={() => pick('csv')}>CSV (.csv)</button></li>
          <li role="none"><button type="button" role="menuitem" onClick={() => pick('xlsx')}>Excel (.xlsx)</button></li>
        </ul>
      )}
    </div>
  );
}
