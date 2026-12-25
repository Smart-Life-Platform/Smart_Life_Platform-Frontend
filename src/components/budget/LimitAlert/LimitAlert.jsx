import { UilExclamationTriangle } from '@iconscout/react-unicons';
import { formatMoney } from '../budgetUtils';
import '../../../styles/budget-alert.css';

const MAX_SHOWN = 3;

export default function LimitAlert({ items, onView, onDismiss }) {
  if (!items.length) return null;
  const shown = items.slice(0, MAX_SHOWN);
  const rest = items.length - shown.length;
  return (
    <div className="b-limit-alert" role="status">
      <UilExclamationTriangle size="16" className="b-limit-alert__icon" />
      <div className="b-limit-alert__body">
        <strong>{items.length === 1 ? 'Budget limit exceeded' : `Budget limit exceeded in ${items.length} categories`}</strong>
        <ul>
          {shown.map((item) => (
            <li key={item.id}>
              <span>{item.name}</span>
              <span>{formatMoney(item.total)} / {formatMoney(item.limit)} <em>(+{formatMoney(item.over)})</em></span>
            </li>
          ))}
        </ul>
        {rest > 0 && <small>and {rest} more</small>}
      </div>
      <div className="b-limit-alert__actions">
        {onView && <button type="button" className="b-link" onClick={onView}>View limits</button>}
        <button type="button" className="b-icon-btn" onClick={onDismiss} aria-label="Dismiss limit alert">×</button>
      </div>
    </div>
  );
}
