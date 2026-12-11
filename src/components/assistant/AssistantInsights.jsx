import { UilCalendarAlt, UilListUl, UilWallet } from '@iconscout/react-unicons';
import AssistantGlyph from '../common/AssistantGlyph';

const ICONS = { tasks: UilListUl, budget: UilWallet, events: UilCalendarAlt };

export function formatUpdated(updatedAt) {
  if (!updatedAt) return '';
  const minutes = Math.max(0, Math.round((Date.now() - new Date(updatedAt).getTime()) / 60000));
  if (minutes < 1) return 'Updated just now';
  if (minutes < 60) return `Updated ${minutes} min ago`;
  return `Updated ${Math.round(minutes / 60)} h ago`;
}

export default function AssistantInsights({ insights = [], updatedAt = null }) {
  return (
    <section className="assistant-card assistant-insights" aria-label="For you">
      <header className="assistant-card-head">
        <h2><AssistantGlyph size={13} /> For you</h2>
        {updatedAt && <span>{formatUpdated(updatedAt)}</span>}
      </header>

      {insights.length === 0 ? (
        <p className="assistant-rail-empty">Insights will appear here once there is something to look at.</p>
      ) : (
        <ul className="assistant-insight-list">
          {insights.map((item) => {
            const Icon = ICONS[item.kind] || UilListUl;
            return (
              <li key={item.id}>
                <span className="assistant-insight-icon"><Icon size="14" /></span>
                <div>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                  {item.source && <small>{item.source}</small>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
