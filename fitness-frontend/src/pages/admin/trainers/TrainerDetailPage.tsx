import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { trainersApi } from '../../../api/endpoints';
import { Button } from '../../../components/ui/Button';
import { Badge, Card, EmptyState, ErrorState, LoadingState, PageHeader, QueryView, Table } from '../../../components/ui/Display';
import { Icon } from '../../../components/Icon';
import { WorkSlotsView } from '../../../components/WorkSlotsView';
import { SessionList } from '../../../components/SessionList';
import { MembershipSummary } from '../../../components/StatusBadges';
import { usePageTitle } from '../../../lib/hooks';
import { addDays, initials, isoDate } from '../../../lib/format';
import { TrainerFormDialog } from './TrainerFormDialog';
import { ScheduleEditorDialog } from './ScheduleEditorDialog';

export function TrainerDetailPage() {
  const id = Number(useParams().id);
  const trainer = useQuery({ queryKey: ['trainers', id], queryFn: () => trainersApi.get(id) });
  usePageTitle(trainer.data?.full_name ?? 'Тренер');
  const from = isoDate(new Date());
  const to = isoDate(addDays(new Date(), 14));
  const sessions = useQuery({ queryKey: ['sessions', 'trainer', id, from, to], queryFn: () => trainersApi.sessions(id, { date_from: from, date_to: to }) });
  const clients = useQuery({ queryKey: ['trainers', id, 'clients'], queryFn: () => trainersApi.clients(id) });
  const [editOpen, setEditOpen] = useState(false);
  const [schedOpen, setSchedOpen] = useState(false);

  const back = (
    <Link to="/admin/trainers" className="back-link">
      <Icon name="arrowLeft" size={16} /> Усі тренери
    </Link>
  );
  if (trainer.isPending)
    return (
      <>
        {back}
        <LoadingState />
      </>
    );
  if (trainer.isError)
    return (
      <>
        {back}
        <ErrorState error={trainer.error} onRetry={() => trainer.refetch()} />
      </>
    );
  const t = trainer.data;

  return (
    <>
      <PageHeader
        back={back}
        title={t.full_name}
        description={t.specialization}
        actions={
          <>
            <Button icon="edit" onClick={() => setEditOpen(true)}>
              Редагувати профіль
            </Button>
            <Button variant="primary" icon="clock" onClick={() => setSchedOpen(true)}>
              Змінити графік
            </Button>
          </>
        }
      />
      <div className="grid-sidebar">
        <div className="stack">
          <Card title="Заняття на 2 тижні" flush>
            <div style={{ padding: '0 var(--space-5)' }}>
              <QueryView query={sessions} empty={<EmptyState icon="calendar" title="Занять не заплановано" text="Створіть заняття в розділі «Розклад»." />}>
                {(rows) => <SessionList sessions={[...rows].sort((a, b) => a.start_at.localeCompare(b.start_at))} />}
              </QueryView>
            </div>
          </Card>
          <Card title="Клієнти тренера" subtitle="Ті, хто записувався на заняття цього тренера" flush>
            <QueryView query={clients} empty={<EmptyState icon="users" title="Клієнтів поки немає" text="Клієнти зʼявляться після першого запису на заняття." />}>
              {(rows) => (
                <Table caption="Клієнти тренера">
                  <thead>
                    <tr>
                      <th scope="col">Клієнт</th>
                      <th scope="col">Телефон</th>
                      <th scope="col">Абонемент</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <Link to={`/admin/clients/${c.id}`} className="cell-main">
                            {c.full_name}
                          </Link>
                        </td>
                        <td className="num nowrap">{c.phone}</td>
                        <td>
                          <MembershipSummary m={c.active_membership} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </QueryView>
          </Card>
        </div>
        <div className="stack">
          <Card>
            <div className="profile-head">
              <span className="avatar avatar--lg" aria-hidden="true">
                {initials(t.full_name)}
              </span>
              <div className="profile-head__text">
                <p className="cell-main">{t.full_name}</p>
                {t.is_active ? <Badge tone="success">Активний</Badge> : <Badge tone="danger">Неактивний</Badge>}
              </div>
            </div>
            <dl className="dl" style={{ marginTop: 'var(--space-5)' }}>
              <dt>Телефон</dt>
              <dd className="num">{t.phone || '—'}</dd>
              <dt>Email</dt>
              <dd>{t.email || '—'}</dd>
              <dt>Про тренера</dt>
              <dd>{t.bio || '—'}</dd>
            </dl>
          </Card>
          <Card title="Графік роботи" actions={<Button size="sm" variant="ghost" icon="edit" aria-label="Змінити графік роботи" onClick={() => setSchedOpen(true)} />}>
            <WorkSlotsView slots={t.schedule} />
          </Card>
        </div>
      </div>
      <TrainerFormDialog open={editOpen} trainer={t} onClose={() => setEditOpen(false)} />
      <ScheduleEditorDialog open={schedOpen} trainer={t} onClose={() => setSchedOpen(false)} />
    </>
  );
}
