import { getIcon } from '../icons';
import { formatMoney, categoryColor } from '../budgetUtils';

export default function CategoryExpenses({ items }) {
  if (!items.length) return <p className="b-empty">No expenses for this period</p>;
  return (
    <ul className="cat-list">
      {items.map(({ category, total, percent }) => {
        const Icon = getIcon(category.icon);
        return (
          <li key={category.id} className="cat-list__item">
            <span className="b-icon-circle" style={{ color: categoryColor(category.color) }}>
              <Icon size="15" />
            </span>
            <div className="cat-list__body">
              <div className="cat-list__row">
                <span>{category.name}</span>
                <strong>{formatMoney(total)}</strong>
              </div>
              <div className="b-progress">
                <div className="b-progress__bar" style={{ width: `${percent}%`, background: categoryColor(category.color) }} />
              </div>
              <small>{percent}%</small>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
