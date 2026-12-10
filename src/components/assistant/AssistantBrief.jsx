import { useState } from 'react';
import { UilCalendarAlt } from '@iconscout/react-unicons';

const PERIODS = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This week' },
];

export const percent = (completed, total) => (total > 0 ? Math.round((completed / total) * 100) : 0);

export default function AssistantBrief({ brief, onPlan, disabled = false }) {
  const [period, setPeriod] = useState('today');
  const data = brief?.[period];
  const isWeek = period === 'week';
  const label = isWeek ? brief?.weekLabel : brief?.todayLabel;
  const done = percent(data?.completed, data?.total);

  return (
    <section className="assistant-card assistant-brief" aria-label={isWeek ? 'Your weekly brief' : 'Your daily brief'}>
      <header className="assistant-card-head">
        <h2><UilCalendarAlt size="14" /> {isWeek ? 'Your weekly brief' : 'Your daily brief'}</h2>
        {label && <span>{label}</span>}
      </header>

      <div className="assistant-segment" role="tablist" aria-label="Brief period">
        {PERIODS.map(({ id, label: text }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={period === id}
            className={period === id ? 'active' : ''}
            onClick={() => setPeriod(id)}
          >
            {text}
          </button>
        ))}
      </div>

      {!data ? (
        <p className="assistant-rail-empty">Your brief will appear here once there are tasks and events to summarise.</p>
      ) : (
        <>
          <div className="assistant-progress-head">
            <strong>{data.completed} of {data.total} tasks completed</strong>
            <span>{done}%</span>
          </div>
          <div
            className="assistant-progress"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={done}
            aria-label="Tasks completed"
          >
            <i style={{ width: `${done}%` }} />
          </div>
          {data.delta && <p className="assistant-delta">{data.delta}</p>}

          <dl className="assistant-facts">
            {data.importantTask && (<><dt>Important task</dt><dd>{data.importantTask}</dd></>)}
            {data.upNext && (<><dt>Up next</dt><dd>{data.upNext}</dd></>)}
            {data.financialInsight && (<><dt>Financial insight</dt><dd>{data.financialInsight}</dd></>)}
          </dl>

          <button type="button" className="assistant-plan" onClick={onPlan} disabled={disabled}>
            Plan my day with these insights →
          </button>
        </>
      )}
    </section>
  );
}
