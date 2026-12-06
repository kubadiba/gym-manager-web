import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { reportsApi } from '../../api/endpoints';
import { ButtonLink } from '../../components/ui/Button';
import { Badge, Card, EmptyState, ErrorState, PageHeader, QueryView } from '../../components/ui/Display';
import { SessionList } from '../../components/SessionList';
import { usePageTitle } from '../../lib/hooks';
import { fmt, plural } from '../../lib/format';
import { useAuth } from '../../auth/AuthContext';

const todayLong = new Intl.DateTimeFormat('uk-UA', { weekday: 'long', day: 'numeric', month: 'long' });

export function DashboardPage() {
  usePageTitle('Огляд');
  const { user } = useAuth();
  const q = useQuery({ queryKey: ['dashboard'], queryFn: reportsApi.dashboard, refetchInterval: 60_000 });
  const firstName = user?.full_name.split(' ')[1] ?? user?.full_name ?? '';

  return (
    <>
      <PageHeader
        title={`Вітаємо, ${firstName}`}
        description={`Сьогодні ${todayLong.format(new Date())}. Ось що відбувається в клубі.`}
        actions={
          <>
            <ButtonLink to="/admin/sessions" icon="calendar">
              Розклад
            </ButtonLink>
            <ButtonLink to="/admin/visits" variant="primary" icon="door">
              Відмітити прихід
            </ButtonLink>
          </>
        }
      />
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <div className="stack">
          <section aria-label="Ключові показники" className="kpi-grid">
            {[
              { label: 'Клієнтів', value: q.data?.clients_total, to: '/admin/clients' },
              { label: 'Активних абонементів', value: q.data?.active_memberships, to: '/admin/memberships' },
              { label: 'Відвідувань сьогодні', value: q.data?.visits_today, to: '/admin/visits' },
              { label: 'Зараз у клубі', value: q.data?.inside_now, to: '/admin/visits' },
              { label: 'Дохід за місяць', value: q.data?.income_month, to: '/admin/reports', money: true },
            ].map((k) => (
              <div key={k.label} className="card kpi">
                <span className="kpi__label">{k.label}</span>
                <span className="kpi__value">
                  {q.isPending ? <><span className="skeleton" style={{ display: "block", width: "4ch", height: "2rem" }} aria-hidden="true" /><span className="visually-hidden">Завантаження</span></> : k.money ? fmt.money(k.value) : fmt.number(k.value)}
                </span>
                <Link to={k.to} className="kpi__meta">
                  Детальніше<span className="visually-hidden">: {k.label}</span>
                </Link>
              </div>
            ))}
          </section>

          <div className="grid-2">
            <Card
              title="Абонементи закінчуються"
              subtitle="Нагадайте клієнтам про продовження"
              flush
              actions={
                <ButtonLink to="/admin/notifications" size="sm" variant="ghost">
                  Сповіщення
                </ButtonLink>
              }
            >
              <div style={{ padding: '0 var(--space-5)' }}>
                <QueryView
                  query={q}
                  isEmpty={(d) => d.expiring_soon.length === 0}
                  empty={<EmptyState icon="checkCircle" title="Найближчим часом нічого не спливає" text="Тут зʼявляться абонементи, термін яких закінчується." />}
                >
                  {(d) => (
                    <ul className="list">
                      {d.expiring_soon.map((m) => (
                        <li key={m.id}>
                          <div className="list__main">
                            <Link to={`/admin/clients/${m.client_id}`} className="list__title" style={{ display: 'block' }}>
                              {m.client_name}
                            </Link>
                            <p className="list__meta">
                              {m.tariff_name} · до {fmt.date(m.end_date)}
                            </p>
                          </div>
                          <Badge tone={m.days_left <= 2 ? 'danger' : 'warning'}>
                            {m.days_left <= 0 ? 'Сьогодні' : `ще ${plural(m.days_left, ['день', 'дні', 'днів'])}`}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </QueryView>
              </div>
            </Card>
            <Card
              title="Найближчі заняття"
              flush
              actions={
                <ButtonLink to="/admin/sessions" size="sm" variant="ghost">
                  Увесь розклад
                </ButtonLink>
              }
            >
              <div style={{ padding: '0 var(--space-5)' }}>
                <QueryView
                  query={q}
                  isEmpty={(d) => d.upcoming_sessions.length === 0}
                  empty={<EmptyState icon="calendar" title="Занять не заплановано" text="Заплануйте заняття в розділі «Розклад»." />}
                >
                  {(d) => <SessionList sessions={d.upcoming_sessions} />}
                </QueryView>
              </div>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
