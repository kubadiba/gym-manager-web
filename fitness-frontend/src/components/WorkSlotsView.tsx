import type { WorkSlot } from '../api/types';
import { WEEKDAYS } from '../lib/format';

/** Read-only weekly work schedule: one row per weekday. */
export function WorkSlotsView({ slots }: { slots: WorkSlot[] }) {
  const byDay = WEEKDAYS.map((_, i) =>
    slots
      .filter((s) => s.weekday === i)
      .sort((a, b) => a.start_time.localeCompare(b.start_time))
      .map((s) => `${s.start_time.slice(0, 5)}–${s.end_time.slice(0, 5)}`),
  );
  return (
    <dl className="slots-view">
      {WEEKDAYS.map((d, i) => (
        <div key={d} style={{ display: 'contents' }}>
          <dt>{d}</dt>
          <dd>{byDay[i].length ? byDay[i].join(', ') : <span className="muted">вихідний</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
