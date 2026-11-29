import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingsApi, clientsApi, hallsApi, sessionsApi, trainersApi } from '../../../api/endpoints';
import type { Booking, Session, SessionKind } from '../../../api/types';
import { errorMessage } from '../../../api/client';
import { Button } from '../../../components/ui/Button';
import { Card, EmptyState, PageHeader, QueryView } from '../../../components/ui/Display';
import { ConfirmDialog, Dialog } from '../../../components/ui/Dialog';
import { Field, Select } from '../../../components/ui/Field';
import { Segmented } from '../../../components/ui/Tabs';
import { useToast } from '../../../components/ui/Toast';
import { WeekNav, WeekSchedule, weekRange } from '../../../components/WeekSchedule';
import { SessionList } from '../../../components/SessionList';
import { AttendanceList } from '../../../components/AttendanceList';
import { SessionStatusBadge } from '../../../components/StatusBadges';
import { usePageTitle } from '../../../lib/hooks';
import { fmt, labels, parseDate, startOfWeek } from '../../../lib/format';
import { SessionFormDialog } from './SessionFormDialog';

function SessionDetailDialog({
  session,
  onClose,
  onEdit,
}: {
  session: Session | null;
  onClose: () => void;
  onEdit: (s: Session) => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [clientId, setClientId] = useState('');
  const [bookErr, setBookErr] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [toCancel, setToCancel] = useState<Booking | null>(null);
  const clients = useQuery({ queryKey: ['clients', 'all'], queryFn: () => clientsApi.list(), enabled: !!session && session.status === 'scheduled' });

  if (!session) return <Dialog open={false} onClose={onClose} title="" />;
  const s = session;
  const editable = s.status === 'scheduled';

  async function book() {
    if (!clientId) {
      setBookErr('Оберіть клієнта');
      document.getElementById('book-client')?.focus();
      return;
    }
    setBooking(true);
    setBookErr(null);
    try {
      const b = await sessionsApi.book(s.id, Number(clientId));
      qc.invalidateQueries({ queryKey: ['sessions'] });
      toast.success(`${b.client_name} записаний на «${s.title}»`);
      setClientId('');
    } catch (e) {
      setBookErr(errorMessage(e));
    } finally {
      setBooking(false);
    }
  }

  return (
    <>
      <Dialog
        open
        wide
        onClose={onClose}
        title={s.title}
        description={`${fmt.dayLong(parseDate(s.start_at))}, ${fmt.timeRange(s.start_at, s.end_at)}`}
        footer={
          editable ? (
            <>
              <Button variant="danger-ghost" icon="ban" onClick={() => setCancelOpen(true)}>
                Скасувати заняття
              </Button>
              <Button icon="edit" onClick={() => onEdit(s)}>
                Редагувати
              </Button>
              <Button variant="primary" onClick={onClose}>
                Готово
              </Button>
            </>
          ) : (
            <Button onClick={onClose}>Закрити</Button>
          )
        }
      >
        <div className="stack">
          <dl className="dl">
            <dt>Статус</dt>
            <dd>
              <SessionStatusBadge status={s.status} />
            </dd>
            <dt>Формат</dt>
            <dd>{labels.sessionKind[s.kind]}</dd>
            <dt>Тренер</dt>
            <dd>{s.trainer_name}</dd>
            <dt>Зал</dt>
            <dd>{s.hall_name}</dd>
            <dt>Місця</dt>
            <dd className="num">
              зайнято {s.booked_count} з {s.capacity}
            </dd>
            <dt>Ціна</dt>
            <dd className="num">{s.price > 0 ? fmt.money(s.price) : 'За абонементом'}</dd>
          </dl>

          {editable && (
            <section aria-labelledby="book-title" className="stack stack--sm">
              <h3 id="book-title">Записати клієнта</h3>
              <div className="toolbar" style={{ marginBottom: 0 }}>
                <Field label="Клієнт" error={bookErr}>
                  <Select id="book-client" value={clientId} onChange={(e) => setClientId(e.target.value)} disabled={clients.isPending}>
                    <option value="">{clients.isPending ? 'Завантаження…' : 'Оберіть клієнта'}</option>
                    {clients.data?.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.full_name}
                        {c.active_membership ? '' : ' (без абонемента)'}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Button variant="secondary" icon="plus" loading={booking} onClick={book}>
                  Записати
                </Button>
              </div>
            </section>
          )}

          <section aria-labelledby="att-title" className="stack stack--sm">
            <h3 id="att-title">Записані клієнти</h3>
            <AttendanceList session={s} canCancel onCancel={setToCancel} />
          </section>
        </div>
      </Dialog>
      <ConfirmDialog
        open={cancelOpen}
        title={`Скасувати заняття «${s.title}»?`}
        message={`Усі записані клієнти (${s.booked_count}) отримають сповіщення про скасування. Відновити заняття не вийде.`}
        confirmLabel="Скасувати заняття"
        onConfirm={async () => {
          await sessionsApi.cancel(s.id);
          qc.invalidateQueries({ queryKey: ['sessions'] });
          qc.invalidateQueries({ queryKey: ['dashboard'] });
          toast.success('Заняття скасовано, клієнтів сповіщено');
          onClose();
        }}
        onClose={() => setCancelOpen(false)}
      />
      <ConfirmDialog
        open={!!toCancel}
        title={`Скасувати запис клієнта ${toCancel?.client_name ?? ''}?`}
        message="Місце на занятті звільниться."
        confirmLabel="Скасувати запис"
        onConfirm={async () => {
          await bookingsApi.cancel(toCancel!.id);
          qc.invalidateQueries({ queryKey: ['sessions'] });
          toast.success('Запис скасовано');
        }}
        onClose={() => setToCancel(null)}
      />
    </>
  );
}

export function SessionsPage() {
  usePageTitle('Розклад');
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [view, setView] = useState<'week' | 'list'>('week');
  const [trainer, setTrainer] = useState('');
  const [hall, setHall] = useState('');
  const [kind, setKind] = useState<SessionKind | ''>('');
  const range = weekRange(weekStart);
  const q = useQuery({
    queryKey: ['sessions', range, trainer, hall, kind],
    queryFn: () =>
      sessionsApi.list({ ...range, trainer_id: trainer ? Number(trainer) : undefined, hall_id: hall ? Number(hall) : undefined, kind }),
    placeholderData: (p) => p,
  });
  const trainers = useQuery({ queryKey: ['trainers'], queryFn: trainersApi.list });
  const halls = useQuery({ queryKey: ['halls'], queryFn: hallsApi.list });

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = q.data?.find((s) => s.id === selectedId) ?? null;
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Session | null>(null);

  const filtered = !!(trainer || hall || kind);

  return (
    <>
      <PageHeader
        title="Розклад занять"
        description="Групові та індивідуальні заняття, записи клієнтів і відмітка присутності."
        actions={
          <Button
            variant="primary"
            icon="plus"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            Запланувати заняття
          </Button>
        }
      />
      <div className="toolbar" role="search" aria-label="Фільтри розкладу">
        <Field label="Тренер">
          <Select value={trainer} onChange={(e) => setTrainer(e.target.value)}>
            <option value="">Усі тренери</option>
            {trainers.data?.map((t) => (
              <option key={t.id} value={t.id}>
                {t.full_name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Зал">
          <Select value={hall} onChange={(e) => setHall(e.target.value)}>
            <option value="">Усі зали</option>
            {halls.data?.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Формат">
          <Select value={kind} onChange={(e) => setKind(e.target.value as SessionKind | '')}>
            <option value="">Усі формати</option>
            <option value="group">Групові</option>
            <option value="individual">Індивідуальні</option>
          </Select>
        </Field>
      </div>
      <Card
        title={<span className="visually-hidden">Заняття тижня</span>}
        actions={
          <div className="row" style={{ width: '100%', justifyContent: 'space-between' }}>
            <WeekNav weekStart={weekStart} onChange={(d) => setWeekStart(startOfWeek(d))} />
            <Segmented
              label="Вигляд розкладу"
              value={view}
              onChange={setView}
              options={[
                { value: 'week', label: 'Тиждень' },
                { value: 'list', label: 'Список' },
              ]}
            />
          </div>
        }
      >
        <QueryView
          query={q}
          loadingLabel="Завантажуємо розклад…"
          isEmpty={(rows) => view === 'list' && rows.length === 0}
          empty={
            <EmptyState
              icon="calendar"
              title={filtered ? 'За цими фільтрами занять немає' : 'На цей тиждень занять немає'}
              text={filtered ? 'Змініть тренера, зал або формат.' : 'Заплануйте заняття або перейдіть на інший тиждень.'}
            />
          }
        >
          {(rows) =>
            view === 'week' ? (
              <WeekSchedule sessions={rows} weekStart={weekStart} onSelect={(s) => setSelectedId(s.id)} />
            ) : (
              <SessionList
                sessions={[...rows].sort((a, b) => a.start_at.localeCompare(b.start_at))}
                action={(s) => (
                  <Button size="sm" variant="ghost" onClick={() => setSelectedId(s.id)} aria-label={`Деталі заняття ${s.title}, ${fmt.dateTime(s.start_at)}`}>
                    Деталі
                  </Button>
                )}
              />
            )
          }
        </QueryView>
      </Card>

      <SessionDetailDialog
        key={selected?.id ?? 'none'}
        session={selected}
        onClose={() => setSelectedId(null)}
        onEdit={(s) => {
          setSelectedId(null);
          setEditing(s);
          setFormOpen(true);
        }}
      />
      <SessionFormDialog open={formOpen} session={editing} onClose={() => setFormOpen(false)} />
    </>
  );
}
