import type { Session } from '../api/types';
import { addDays, fmt, isoDate, labels, parseDate, WEEKDAYS, WEEKDAYS_SHORT } from '../lib/format';
import { Button } from './ui/Button';

const rangeFmt = new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'long' });

export function WeekNav({ weekStart, onChange }: { weekStart: Date; onChange: (d: Date) => void }) {
  const end = addDays(weekStart, 6);
  return (
    <div className="week-nav" role="group" aria-label="Вибір тижня">
      <Button variant="secondary" icon="chevronLeft" aria-label="Попередній тиждень" onClick={() => onChange(addDays(weekStart, -7))} />
      <span className="week-nav__label" aria-live="polite">
        {rangeFmt.format(weekStart)} – {rangeFmt.format(end)}
      </span>
      <Button variant="secondary" icon="chevronRight" aria-label="Наступний тиждень" onClick={() => onChange(addDays(weekStart, 7))} />
      <Button variant="ghost" onClick={() => onChange(new Date())}>
        Цей тиждень
      </Button>
    </div>
  );
}

export function weekRange(weekStart: Date) {
  return { date_from: isoDate(weekStart), date_to: isoDate(addDays(weekStart, 6)) };
}

/** Seven-column week grid. Each session is a button opening details. */
export function WeekSchedule({
  sessions,
  weekStart,
  onSelect,
  extraLabel,
}: {
  sessions: Session[];
  weekStart: Date;
  onSelect: (s: Session) => void;
  extraLabel?: (s: Session) => string | null;
}) {
  const todayIso = isoDate(new Date());
  return (
    <>
      <div className="legend" aria-hidden="true">
        <span className="legend__item">
          <span className="legend__swatch" style={{ background: 'var(--color-accent-solid)' }} /> Групове
        </span>
        <span className="legend__item">
          <span className="legend__swatch" style={{ background: 'var(--color-warning-solid)' }} /> Індивідуальне
        </span>
        <span className="legend__item">
          <span className="legend__swatch" style={{ background: 'var(--color-border)' }} /> Скасоване
        </span>
      </div>
      <div className="week" role="region" aria-label="Розклад на тиждень" tabIndex={0}>
        {WEEKDAYS.map((_name, i) => {
          const day = addDays(weekStart, i);
          const iso = isoDate(day);
          const items = sessions
            .filter((s) => isoDate(parseDate(s.start_at)) === iso)
            .sort((a, b) => a.start_at.localeCompare(b.start_at));
          return (
            <section key={iso} className="week__day" aria-labelledby={`day-${iso}`}>
              <h3 id={`day-${iso}`} className="week__day-head" data-today={iso === todayIso}>
                {WEEKDAYS_SHORT[i]}, {day.getDate()}
                <span className="visually-hidden">
                  {' '}
                  — {fmt.dayLong(day)}
                  {iso === todayIso ? ', сьогодні' : ''}
                </span>
              </h3>
              {items.length === 0 ? (
                <p className="week__empty">Занять немає</p>
              ) : (
                items.map((s) => {
                  const extra = extraLabel?.(s);
                  return (
                    <button key={s.id} type="button" className="session-tile" data-kind={s.kind} data-status={s.status} onClick={() => onSelect(s)}>
                      <span className="session-tile__time">{fmt.timeRange(s.start_at, s.end_at)}</span>
                      <span className="session-tile__title">{s.title}</span>
                      <span className="session-tile__meta">
                        {s.trainer_name} · {s.hall_name}
                      </span>
                      <span className="session-tile__meta num">
                        {s.status === 'cancelled'
                          ? 'Скасовано'
                          : s.status === 'completed'
                            ? 'Відбулося'
                            : `${labels.sessionKind[s.kind]} · ${s.booked_count}/${s.capacity}`}
                        {extra ? ` · ${extra}` : ''}
                      </span>
                    </button>
                  );
                })
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
