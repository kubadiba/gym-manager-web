import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { bookingsApi, clientsApi, visitsApi } from '../../../api/endpoints';
import { Button } from '../../../components/ui/Button';
import { Callout, Card, EmptyState, ErrorState, LoadingState, PageHeader, QueryView } from '../../../components/ui/Display';
import { ConfirmDialog } from '../../../components/ui/Dialog';
import { Tabs } from '../../../components/ui/Tabs';
import { Icon } from '../../../components/Icon';
import { MembershipBadge } from '../../../components/StatusBadges';
import { BookingsTable, MembershipsTable, VisitsTable, byDateDesc } from '../../../components/DataTables';
import { useApiMutation } from '../../../lib/mutations';
import { usePageTitle } from '../../../lib/hooks';
import { fmt, initials, plural } from '../../../lib/format';
import { ClientFormDialog } from './ClientFormDialog';
import { SellMembershipDialog } from '../memberships/SellMembershipDialog';
import { MembershipActions } from '../memberships/MembershipActions';

export function ClientDetailPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const client = useQuery({ queryKey: ['clients', id], queryFn: () => clientsApi.get(id) });
  usePageTitle(client.data?.full_name ?? 'Клієнт');
  const [tab, setTab] = useState('memberships');
  const memberships = useQuery({ queryKey: ['memberships', 'client', id], queryFn: () => clientsApi.memberships(id) });
  const visits = useQuery({ queryKey: ['clients', id, 'visits'], queryFn: () => clientsApi.visits(id), enabled: tab === 'visits' });
  const bookings = useQuery({ queryKey: ['clients', id, 'bookings'], queryFn: () => clientsApi.bookings(id), enabled: tab === 'bookings' });

  const [editOpen, setEditOpen] = useState(false);
  const [sellOpen, setSellOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [cancelBooking, setCancelBooking] = useState<number | null>(null);

  const checkIn = useApiMutation(() => visitsApi.checkIn(id), {
    invalidate: [['clients'], ['visits'], ['dashboard']],
    success: 'Прихід зареєстровано',
  });
  const del = useApiMutation(() => clientsApi.remove(id), { invalidate: [['clients'], ['dashboard']], success: 'Клієнта видалено', silentError: true });
  const cancelB = useApiMutation((bid: number) => bookingsApi.cancel(bid), {
    invalidate: [['clients', id, 'bookings'], ['sessions']],
    success: 'Запис скасовано',
    silentError: true,
  });

  const back = (
    <Link to="/admin/clients" className="back-link">
      <Icon name="arrowLeft" size={16} /> Усі клієнти
    </Link>
  );

  if (client.isPending)
    return (
      <>
        {back}
        <LoadingState />
      </>
    );
  if (client.isError)
    return (
      <>
        {back}
        <h1 id="page-title" tabIndex={-1} className="visually-hidden">
          Клієнт
        </h1>
        <ErrorState error={client.error} onRetry={() => client.refetch()} />
      </>
    );

  const c = client.data;
  const am = c.active_membership;

  return (
    <>
      <PageHeader
        back={back}
        title={c.full_name}
        actions={
          <>
            <Button icon="door" loading={checkIn.isPending} onClick={() => checkIn.mutate(undefined)}>
              Відмітити прихід
            </Button>
            <Button icon="edit" onClick={() => setEditOpen(true)}>
              Редагувати
            </Button>
            <Button variant="primary" icon="card" onClick={() => setSellOpen(true)}>
              Продати абонемент
            </Button>
          </>
        }
      />

      <div className="grid-sidebar">
        <div className="stack">
          <Card flush>
            <Tabs
              label="Історія клієнта"
              value={tab}
              onChange={setTab}
              tabs={[
                { id: 'memberships', label: 'Абонементи' },
                { id: 'visits', label: 'Відвідування' },
                { id: 'bookings', label: 'Записи на заняття' },
              ]}
            >
              {tab === 'memberships' && (
                <QueryView
                  query={memberships}
                  empty={
                    <EmptyState
                      icon="card"
                      title="Абонементів ще немає"
                      text="Продайте клієнту абонемент, щоб він міг відвідувати клуб."
                      action={
                        <Button variant="primary" onClick={() => setSellOpen(true)}>
                          Продати абонемент
                        </Button>
                      }
                    />
                  }
                >
                  {(rows) => (
                    <MembershipsTable
                      caption="Абонементи клієнта"
                      rows={[...rows].sort(byDateDesc((m) => m.start_date))}
                      actions={(m) => <MembershipActions m={m} />}
                    />
                  )}
                </QueryView>
              )}
              {tab === 'visits' && (
                <QueryView query={visits} empty={<EmptyState icon="door" title="Відвідувань ще не було" text="Кожен прихід до клубу зʼявиться тут." />}>
                  {(rows) => <VisitsTable caption="Відвідування клієнта" rows={[...rows].sort(byDateDesc((v) => v.check_in_at))} />}
                </QueryView>
              )}
              {tab === 'bookings' && (
                <QueryView query={bookings} empty={<EmptyState icon="calendar" title="Записів на заняття немає" text="Записати клієнта можна в розділі «Розклад»." />}>
                  {(rows) => (
                    <BookingsTable
                      caption="Записи клієнта на заняття"
                      rows={[...rows].sort(byDateDesc((b) => b.session_start_at))}
                      actions={(b) =>
                        b.status === 'booked' ? (
                          <Button size="sm" variant="danger-ghost" onClick={() => setCancelBooking(b.id)} aria-label={`Скасувати запис на ${b.session_title}`}>
                            Скасувати
                          </Button>
                        ) : null
                      }
                    />
                  )}
                </QueryView>
              )}
            </Tabs>
          </Card>
        </div>

        <div className="stack">
          <Card>
            <div className="profile-head">
              <span className="avatar avatar--lg" aria-hidden="true">
                {initials(c.full_name)}
              </span>
              <div className="profile-head__text">
                <p className="cell-main">{c.full_name}</p>
                <p className="caption">Клієнт з {fmt.date(c.created_at)}</p>
              </div>
            </div>
            <dl className="dl" style={{ marginTop: 'var(--space-5)' }}>
              <dt>Телефон</dt>
              <dd className="num">
                <a href={`tel:${c.phone.replace(/\s/g, '')}`}>{c.phone}</a>
              </dd>
              <dt>Email</dt>
              <dd>{c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : '—'}</dd>
              <dt>Дата народження</dt>
              <dd>
                {fmt.date(c.birth_date)}
                {c.age != null && <span className="muted"> · {plural(c.age, ['рік', 'роки', 'років'])}</span>}
              </dd>
              <dt>Останній візит</dt>
              <dd>{fmt.dateTime(c.last_visit_at)}</dd>
              <dt>Нотатки</dt>
              <dd>{c.notes || '—'}</dd>
            </dl>
          </Card>
          <Card title="Поточний абонемент" headingLevel={2}>
            {am ? (
              <div className="stack stack--sm">
                <div className="row">
                  <strong>{am.tariff_name}</strong>
                  <MembershipBadge status={am.status} />
                </div>
                <p className="caption">
                  до {fmt.date(am.end_date)} · ще {plural(am.days_left, ['день', 'дні', 'днів'])}
                  {am.visits_left != null && <> · {plural(am.visits_left, ['відвідування', 'відвідування', 'відвідувань'])}</>}
                </p>
                {am.days_left <= 7 && am.status === 'active' && (
                  <Callout tone="warning" title="Абонемент скоро закінчиться">
                    Запропонуйте клієнту продовження.
                  </Callout>
                )}
              </div>
            ) : (
              <p className="muted">Активного абонемента немає.</p>
            )}
          </Card>
          <Button variant="danger-ghost" icon="trash" onClick={() => setDeleteOpen(true)}>
            Видалити клієнта
          </Button>
        </div>
      </div>

      <ClientFormDialog open={editOpen} client={c} onClose={() => setEditOpen(false)} />
      <SellMembershipDialog open={sellOpen} onClose={() => setSellOpen(false)} clientId={c.id} clientName={c.full_name} />
      <ConfirmDialog
        open={deleteOpen}
        title={`Видалити клієнта «${c.full_name}»?`}
        message="Буде видалено картку клієнта разом з історією абонементів, відвідувань і записів. Відновити її не вийде."
        confirmLabel="Видалити клієнта"
        onConfirm={async () => {
          await del.mutateAsync(undefined);
          navigate('/admin/clients');
        }}
        onClose={() => setDeleteOpen(false)}
      />
      <ConfirmDialog
        open={cancelBooking != null}
        title="Скасувати запис на заняття?"
        message="Місце на занятті звільниться для інших клієнтів."
        confirmLabel="Скасувати запис"
        onConfirm={() => cancelB.mutateAsync(cancelBooking!)}
        onClose={() => setCancelBooking(null)}
      />
    </>
  );
}
