import { useQuery } from '@tanstack/react-query';
import { meApi } from '../../api/endpoints';
import { ButtonLink } from '../../components/ui/Button';
import { Callout, Card, EmptyState, ErrorState, LoadingState, Meter, PageHeader, QueryView } from '../../components/ui/Display';
import { MembershipsTable, byDateDesc } from '../../components/DataTables';
import { MembershipBadge } from '../../components/StatusBadges';
import { usePageTitle } from '../../lib/hooks';
import { fmt, labels, parseDate, plural, pluralWord } from '../../lib/format';

export function ClientHomePage() {
  usePageTitle('Мій абонемент');
  const me = useQuery({ queryKey: ['me', 'client'], queryFn: meApi.client });
  const memberships = useQuery({ queryKey: ['me', 'memberships'], queryFn: meApi.memberships });
  const bookings = useQuery({ queryKey: ['me', 'bookings'], queryFn: meApi.bookings });

  const m = me.data?.active_membership ?? null;
  const totalDays = m ? Math.max(1, Math.round((parseDate(m.end_date).getTime() - parseDate(m.start_date).getTime()) / 86_400_000)) : 1;
  const expiringSoon = m && m.status === 'active' && m.days_left <= 7;
  const now = new Date();
  const upcoming = (bookings.data ?? [])
    .filter((b) => b.status === 'booked' && parseDate(b.session_start_at) >= now)
    .sort((a, b) => a.session_start_at.localeCompare(b.session_start_at))
    .slice(0, 3);

  return (
    <>
      <PageHeader
        title="Мій абонемент"
        description={me.data ? `Вітаємо, ${me.data.full_name.split(' ')[1] ?? me.data.full_name}!` : undefined}
        actions={
          <ButtonLink to="/client/buy" variant="primary" icon="card">
            {m ? 'Купити ще абонемент' : 'Купити абонемент'}
          </ButtonLink>
        }
      />
      {me.isPending ? (
        <LoadingState />
      ) : me.isError ? (
        <ErrorState error={me.error} onRetry={() => me.refetch()} />
      ) : (
        <div className="stack">
          {m ? (
            <section className="membership-hero" aria-labelledby="hero-name">
              <div>
                <p className="membership-hero__label">Поточний абонемент</p>
                <p id="hero-name" className="membership-hero__name">
                  {m.tariff_name}
                </p>
                <p className="muted-on-dark">
                  {labels.tariffKind[m.kind] ?? m.kind} · діє з {fmt.date(m.start_date)} до {fmt.date(m.end_date)}
                </p>
                <div style={{ marginTop: 'var(--space-3)' }}>
                  <MembershipBadge status={m.status} />
                </div>
              </div>
              <div className="membership-hero__stats">
                <div>
                  <p className="membership-hero__stat-value">{m.days_left}</p>
                  <p className="membership-hero__stat-label">{pluralWord(m.days_left, ['день', 'дні', 'днів'])} залишилось</p>
                  <div style={{ marginTop: 'var(--space-2)' }}>
                    <Meter value={m.days_left} max={totalDays} label="Залишок днів абонемента" tone={expiringSoon ? 'warning' : undefined} />
                  </div>
                </div>
                <div>
                  <p className="membership-hero__stat-value">{m.visits_left ?? '∞'}</p>
                  <p className="membership-hero__stat-label">{m.visits_left == null ? 'відвідувань — без обмежень' : 'відвідувань залишилось'}</p>
                </div>
              </div>
            </section>
          ) : (
            <Card>
              <EmptyState
                icon="card"
                title="Активного абонемента немає"
                text="Оберіть тариф і оплатіть онлайн — абонемент почне діяти одразу."
                action={
                  <ButtonLink to="/client/buy" variant="primary">
                    Обрати тариф
                  </ButtonLink>
                }
              />
            </Card>
          )}

          {expiringSoon && (
            <Callout
              tone="warning"
              title={`Абонемент закінчується через ${plural(m!.days_left, ['день', 'дні', 'днів'])}`}
              action={
                <ButtonLink to="/client/buy" size="sm">
                  Продовжити
                </ButtonLink>
              }
            >
              Продовжте його заздалегідь, щоб не пропустити тренування.
            </Callout>
          )}
          {m && m.visits_left != null && m.visits_left <= 2 && (
            <Callout tone="warning" title={`Залишилось ${plural(m.visits_left, ['відвідування', 'відвідування', 'відвідувань'])}`}>
              Після останнього відвідування абонемент перестане діяти.
            </Callout>
          )}

          <div className="grid-2">
            <Card
              title="Найближчі тренування"
              flush
              actions={
                <ButtonLink to="/client/schedule" size="sm" variant="ghost">
                  Записатися
                </ButtonLink>
              }
            >
              <div style={{ padding: '0 var(--space-5)' }}>
                <QueryView
                  query={bookings}
                  isEmpty={() => upcoming.length === 0}
                  empty={
                    <EmptyState
                      icon="calendar"
                      title="Ви ще ні на що не записані"
                      text="Оберіть групове чи індивідуальне заняття в розкладі."
                      action={<ButtonLink to="/client/schedule">Відкрити розклад</ButtonLink>}
                    />
                  }
                >
                  {() => (
                    <ul className="list">
                      {upcoming.map((b) => {
                        const d = parseDate(b.session_start_at);
                        return (
                          <li key={b.id}>
                            <span className="date-chip" aria-hidden="true">
                              <strong>{d.getDate()}</strong>
                              <span>{fmt.monthShort(d)}</span>
                            </span>
                            <div className="list__main">
                              <p className="list__title">{b.session_title}</p>
                              <p className="list__meta">
                                <span className="num">{fmt.dateTime(b.session_start_at)}</span> · {b.trainer_name} · {b.hall_name}
                              </p>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </QueryView>
              </div>
            </Card>
            <Card title="Історія абонементів" flush>
              <QueryView query={memberships} empty={<EmptyState icon="card" title="Абонементів ще не було" />}>
                {(rows) => <MembershipsTable caption="Мої абонементи" rows={[...rows].sort(byDateDesc((x) => x.start_date))} />}
              </QueryView>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
