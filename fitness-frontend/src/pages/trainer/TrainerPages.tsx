import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { trainersApi } from '../../api/endpoints';
import { useUser } from '../../auth/AuthContext';
import { Button } from '../../components/ui/Button';
import { Callout, Card, EmptyState, PageHeader, QueryView, Table } from '../../components/ui/Display';
import { Dialog } from '../../components/ui/Dialog';
import { Segmented } from '../../components/ui/Tabs';
import { WeekNav, WeekSchedule, weekRange } from '../../components/WeekSchedule';
import { SessionList } from '../../components/SessionList';
import { AttendanceList } from '../../components/AttendanceList';
import { WorkSlotsView } from '../../components/WorkSlotsView';
import { MembershipSummary } from '../../components/StatusBadges';
import { usePageTitle } from '../../lib/hooks';
import { fmt, initials, labels, parseDate, startOfWeek } from '../../lib/format';

function NoTrainerProfile() {
  return <Callout tone="warning" title="Акаунт не повʼязаний з профілем тренера">Зверніться до адміністратора клубу.</Callout>;
}

export function TrainerSchedulePage() {
  usePageTitle('Мій розклад');
  const user = useUser();
  const tid = user.trainer_id;
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [view, setView] = useState<'week' | 'list'>('week');
  const range = weekRange(weekStart);
  const q = useQuery({
    queryKey: ['sessions', 'trainer', tid, range.date_from, range.date_to],
    queryFn: () => trainersApi.sessions(tid!, range),
    enabled: tid != null,
    placeholderData: (p) => p,
  });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = q.data?.find((s) => s.id === selectedId) ?? null;

  if (tid == null) return <NoTrainerProfile />;

  return (
    <>
      <PageHeader title="Мій розклад" description="Ваші заняття на тиждень. Відкрийте заняття, щоб відмітити присутність клієнтів." />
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
          isEmpty={(rows) => view === 'list' && rows.length === 0}
          empty={<EmptyState icon="calendar" title="На цей тиждень занять немає" text="Перейдіть на інший тиждень або зверніться до адміністратора." />}
        >
          {(rows) =>
            view === 'week' ? (
              <WeekSchedule sessions={rows} weekStart={weekStart} onSelect={(s) => setSelectedId(s.id)} />
            ) : (
              <SessionList
                sessions={[...rows].sort((a, b) => a.start_at.localeCompare(b.start_at))}
                action={(s) => (
                  <Button size="sm" variant="ghost" onClick={() => setSelectedId(s.id)} aria-label={`Присутність: ${s.title}, ${fmt.dateTime(s.start_at)}`}>
                    Присутність
                  </Button>
                )}
              />
            )
          }
        </QueryView>
      </Card>
      {selected && (
        <Dialog
          open
          wide
          key={selected.id}
          onClose={() => setSelectedId(null)}
          title={selected.title}
          description={`${fmt.dayLong(parseDate(selected.start_at))}, ${fmt.timeRange(selected.start_at, selected.end_at)} · ${selected.hall_name} · ${labels.sessionKind[selected.kind]}`}
          footer={
            <Button variant="primary" onClick={() => setSelectedId(null)}>
              Готово
            </Button>
          }
        >
          <div className="stack stack--sm">
            <p className="caption num">
              Записано {selected.booked_count} з {selected.capacity}
            </p>
            {selected.status === 'cancelled' && <Callout tone="danger" title="Заняття скасовано" />}
            <AttendanceList session={selected} />
          </div>
        </Dialog>
      )}
    </>
  );
}

export function TrainerClientsPage() {
  usePageTitle('Мої клієнти');
  const user = useUser();
  const tid = user.trainer_id;
  const q = useQuery({ queryKey: ['trainers', tid, 'clients'], queryFn: () => trainersApi.clients(tid!), enabled: tid != null });
  if (tid == null) return <NoTrainerProfile />;
  return (
    <>
      <PageHeader title="Мої клієнти" description="Клієнти, які записувалися на ваші заняття." />
      <Card flush as="div">
        <QueryView query={q} empty={<EmptyState icon="users" title="Клієнтів поки немає" text="Клієнти зʼявляться після першого запису на ваше заняття." />}>
          {(rows) => (
            <Table caption="Мої клієнти">
              <thead>
                <tr>
                  <th scope="col">Клієнт</th>
                  <th scope="col">Телефон</th>
                  <th scope="col" className="num">
                    Вік
                  </th>
                  <th scope="col">Абонемент</th>
                  <th scope="col">Останній візит</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <span className="cell-main">{c.full_name}</span>
                      {c.notes && <span className="cell-sub">{c.notes}</span>}
                    </td>
                    <td className="num nowrap">
                      <a href={`tel:${c.phone.replace(/\s/g, '')}`}>{c.phone}</a>
                    </td>
                    <td className="num">{c.age ?? '—'}</td>
                    <td>
                      <MembershipSummary m={c.active_membership} />
                    </td>
                    <td className="nowrap">{fmt.dateTime(c.last_visit_at)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </QueryView>
      </Card>
    </>
  );
}

export function TrainerProfilePage() {
  usePageTitle('Профіль');
  const user = useUser();
  const tid = user.trainer_id;
  const q = useQuery({ queryKey: ['trainers', tid], queryFn: () => trainersApi.get(tid!), enabled: tid != null });
  if (tid == null) return <NoTrainerProfile />;
  return (
    <>
      <PageHeader title="Мій профіль" description="Дані профілю та графік роботи змінює адміністратор клубу." />
      <QueryView query={q}>
        {(t) => (
          <div className="grid-2">
            <Card>
              <div className="profile-head">
                <span className="avatar avatar--lg" aria-hidden="true">
                  {initials(t.full_name)}
                </span>
                <div className="profile-head__text">
                  <h2 className="card__title">{t.full_name}</h2>
                  <p className="caption">{t.specialization}</p>
                </div>
              </div>
              <dl className="dl" style={{ marginTop: 'var(--space-5)' }}>
                <dt>Телефон</dt>
                <dd className="num">{t.phone || '—'}</dd>
                <dt>Email</dt>
                <dd>{t.email || '—'}</dd>
                <dt>Про мене</dt>
                <dd>{t.bio || '—'}</dd>
              </dl>
            </Card>
            <Card title="Графік роботи">
              <WorkSlotsView slots={t.schedule} />
            </Card>
          </div>
        )}
      </QueryView>
    </>
  );
}
