import type { ReactNode } from 'react';
import type { Session } from '../api/types';
import { fmt, labels, parseDate } from '../lib/format';
import { Badge } from './ui/Display';
import { SessionStatusBadge } from './StatusBadges';

const monthShort = new Intl.DateTimeFormat('uk-UA', { month: 'short' });

export function SessionList({ sessions, action }: { sessions: Session[]; action?: (s: Session) => ReactNode }) {
  return (
    <ul className="list">
      {sessions.map((s) => {
        const d = parseDate(s.start_at);
        return (
          <li key={s.id}>
            <span className="date-chip" aria-hidden="true">
              <strong>{d.getDate()}</strong>
              <span>{monthShort.format(d).replace('.', '')}</span>
            </span>
            <div className="list__main">
              <p className="list__title">{s.title}</p>
              <p className="list__meta">
                <span className="visually-hidden">{fmt.date(s.start_at)}, </span>
                <span className="num">{fmt.timeRange(s.start_at, s.end_at)}</span> · {s.trainer_name} · {s.hall_name}
              </p>
            </div>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <Badge plain tone={s.kind === 'individual' ? 'warning' : 'neutral'}>
                {labels.sessionKind[s.kind]}
              </Badge>
              {s.status !== 'scheduled' ? (
                <SessionStatusBadge status={s.status} />
              ) : (
                <span className="caption num nowrap">
                  {s.booked_count}/{s.capacity} місць
                </span>
              )}
              {action?.(s)}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
