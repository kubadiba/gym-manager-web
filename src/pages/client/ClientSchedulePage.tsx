import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingsApi, meApi, sessionsApi } from '../../api/endpoints';
import type { Session, SessionKind } from '../../api/types';
import { errorMessage } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { Callout, Card, PageHeader, QueryView } from '../../components/ui/Display';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Select } from '../../components/ui/Field';
import { useToast } from '../../components/ui/Toast';
import { WeekNav, WeekSchedule, weekRange } from '../../components/WeekSchedule';
import { usePageTitle } from '../../lib/hooks';
import { fmt, labels, parseDate, startOfWeek } from '../../lib/format';

export function ClientSchedulePage() {
  usePageTitle('Розклад і запис');
  const qc = useQueryClient();
  const toast = useToast();
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [kind, setKind] = useState<SessionKind | ''>('');
  const range = weekRange(weekStart);
  const q = useQuery({ queryKey: ['sessions', range, kind], queryFn: () => sessionsApi.list({ ...range, kind }), placeholderData: (p) => p });
  const myBookings = useQuery({ queryKey: ['me', 'bookings'], queryFn: meApi.bookings });
  const me = useQuery({ queryKey: ['me', 'client'], queryFn: meApi.client });
  const bookedBySession = useMemo(() => {
    const map = new Map<number, number>();
    myBookings.data?.forEach((b) => b.status === 'booked' && map.set(b.session_id, b.id));
    return map;
  }, [myBookings.data]);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = q.data?.find((s) => s.id === selectedId) ?? null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = (s: Session) => {
    setError(null);
    setSelectedId(s.id);
  };

  async function act(s: Session) {
    setBusy(true);
    setError(null);
    const bookingId = bookedBySession.get(s.id);
    try {
      if (bookingId) {
        await bookingsApi.cancel(bookingId);
        toast.success(`Запис на «${s.title}» скасовано`);
      } else {
        await sessionsApi.book(s.id);
        toast.success(`Ви записані на «${s.title}», ${fmt.dateTime(s.start_at)}`);
      }
      qc.invalidateQueries({ queryKey: ['sessions'] });
      qc.invalidateQueries({ queryKey: ['me'] });
      setSelectedId(null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const s = selected;
  const isBooked = s ? bookedBySession.has(s.id) : false;
  const isPast = s ? parseDate(s.start_at) <= new Date() : false;
  const isFull = s ? s.booked_count >= s.capacity : false;
  const noMembership = me.data && !me.data.active_membership;

  return (
    <>
      <PageHeader title="Розклад і запис" description="Оберіть заняття, щоб переглянути деталі й записатися." />
      {noMembership && (
        <div style={{ marginBottom: 'var(--space-4)' }}>
          <Callout tone="warning" title="Для групових занять потрібен активний абонемент">
            Індивідуальні заняття можна оплатити окремо під час запису.
          </Callout>
        </div>
      )}
      <div className="toolbar">
        <Field label="Формат">
          <Select value={kind} onChange={(e) => setKind(e.target.value as SessionKind | '')}>
            <option value="">Усі заняття</option>
            <option value="group">Групові</option>
            <option value="individual">Індивідуальні</option>
          </Select>
        </Field>
      </div>
      <Card title={<span className="visually-hidden">Заняття тижня</span>} actions={<WeekNav weekStart={weekStart} onChange={(d) => setWeekStart(startOfWeek(d))} />}>
        <QueryView query={q} loadingLabel="Завантажуємо розклад…">
          {(rows) => <WeekSchedule sessions={rows} weekStart={weekStart} onSelect={open} extraLabel={(x) => (bookedBySession.has(x.id) ? '✓ ви записані' : null)} />}
        </QueryView>
      </Card>

      {s && (
        <Dialog
          open
          key={s.id}
          onClose={() => setSelectedId(null)}
          title={s.title}
          description={`${fmt.dayLong(parseDate(s.start_at))}, ${fmt.timeRange(s.start_at, s.end_at)}`}
          footer={
            <>
              <Button onClick={() => setSelectedId(null)}>Закрити</Button>
              {s.status === 'scheduled' && !isPast && (isBooked || !isFull) && (
                <Button variant={isBooked ? 'danger' : 'primary'} loading={busy} onClick={() => act(s)}>
                  {isBooked ? 'Скасувати запис' : s.kind === 'individual' && s.price > 0 ? `Записатися й оплатити ${fmt.money(s.price)}` : 'Записатися'}
                </Button>
              )}
            </>
          }
        >
          <div className="stack stack--sm">
            <dl className="dl">
              <dt>Формат</dt>
              <dd>{labels.sessionKind[s.kind]}</dd>
              <dt>Тренер</dt>
              <dd>{s.trainer_name}</dd>
              <dt>Зал</dt>
              <dd>{s.hall_name}</dd>
              <dt>Вільних місць</dt>
              <dd className="num">
                {Math.max(0, s.capacity - s.booked_count)} з {s.capacity}
              </dd>
              <dt>Вартість</dt>
              <dd className="num">{s.price > 0 ? fmt.money(s.price) : 'Входить в абонемент'}</dd>
            </dl>
            {isBooked && <Callout tone="success" title="Ви записані на це заняття" />}
            {s.status === 'cancelled' && <Callout tone="danger" title="Заняття скасовано" />}
            {s.status === 'scheduled' && isPast && <Callout title="Заняття вже почалося або минуло" />}
            {s.status === 'scheduled' && !isPast && isFull && !isBooked && <Callout tone="warning" title="Вільних місць немає" />}
            <div role="alert">{error && <Callout tone="danger" title="Не вдалося виконати дію">{error}</Callout>}</div>
          </div>
        </Dialog>
      )}
    </>
  );
}
