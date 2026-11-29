import { useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingsApi, sessionsApi } from '../api/endpoints';
import type { Booking, Session } from '../api/types';
import { errorMessage } from '../api/client';
import { EmptyState, QueryView } from './ui/Display';
import { Button } from './ui/Button';
import { useToast } from './ui/Toast';
import { BookingBadge } from './StatusBadges';
import { initials, parseDate } from '../lib/format';

/** Bookings of a session with attended / missed marking (admin and the session trainer). */
export function AttendanceList({ session, canCancel, onCancel }: { session: Session; canCancel?: boolean; onCancel?: (b: Booking) => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['sessions', session.id, 'bookings'], queryFn: () => sessionsApi.bookings(session.id) });
  const started = parseDate(session.start_at) <= new Date();

  async function mark(b: Booking, status: 'attended' | 'missed') {
    try {
      await bookingsApi.attendance(b.id, status);
      qc.invalidateQueries({ queryKey: ['sessions'] });
      toast.success(`${b.client_name}: ${status === 'attended' ? 'присутність відмічено' : 'відмічено пропуск'}`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <QueryView
      query={q}
      loadingLabel="Завантажуємо записи…"
      empty={<EmptyState icon="users" title="Записів ще немає" text="Клієнти зʼявляться тут після запису на заняття." />}
    >
      {(rows) => (
        <>
          {!started && session.status === 'scheduled' && (
            <p className="caption" style={{ marginBottom: 'var(--space-2)' }}>
              Відмічати присутність можна після початку заняття.
            </p>
          )}
          <ul className="list">
            {rows.map((b) => (
              <li key={b.id}>
                <span className="avatar" aria-hidden="true">
                  {initials(b.client_name)}
                </span>
                <div className="list__main">
                  <p className="list__title">{b.client_name}</p>
                  <BookingBadge status={b.status} />
                </div>
                {b.status !== 'cancelled' && session.status !== 'cancelled' && (
                  <div className="row">
                    <Button
                      size="sm"
                      variant="secondary"
                      icon="check"
                      aria-pressed={b.status === 'attended'}
                      disabled={!started}
                      onClick={() => mark(b, 'attended')}
                      aria-label={`Був присутній: ${b.client_name}`}
                    >
                      Був
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon="x"
                      aria-pressed={b.status === 'missed'}
                      disabled={!started}
                      onClick={() => mark(b, 'missed')}
                      aria-label={`Пропустив: ${b.client_name}`}
                    >
                      Пропустив
                    </Button>
                    {canCancel && b.status === 'booked' && (
                      <Button size="sm" variant="danger-ghost" onClick={() => onCancel?.(b)} aria-label={`Скасувати запис: ${b.client_name}`}>
                        Скасувати
                      </Button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </QueryView>
  );
}
