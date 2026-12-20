import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { clientsApi, visitsApi } from '../../api/endpoints';
import type { Client, Visit } from '../../api/types';
import { Button } from '../../components/ui/Button';
import { Callout, Card, EmptyState, ErrorState, LoadingState, PageHeader, QueryView } from '../../components/ui/Display';
import { Field, Input, SearchInput } from '../../components/ui/Field';
import { VisitsTable, byDateDesc } from '../../components/DataTables';
import { MembershipSummary } from '../../components/StatusBadges';
import { useApiMutation } from '../../lib/mutations';
import { useDebounced, usePageTitle } from '../../lib/hooks';
import { errorMessage } from '../../api/client';
import { fmt, initials, plural, today } from '../../lib/format';

export function VisitsPage() {
  usePageTitle('Відвідування');
  const [search, setSearch] = useState('');
  const [date, setDate] = useState(today());
  const term = useDebounced(search.trim(), 250);
  const [lastResult, setLastResult] = useState<{ tone: 'success' | 'danger'; title: string; text: string } | null>(null);

  const found = useQuery({
    queryKey: ['clients', { search: term, status: '' }],
    queryFn: () => clientsApi.list({ search: term }),
    enabled: term.length >= 2,
  });
  const todayVisits = useQuery({ queryKey: ['visits', today()], queryFn: () => visitsApi.list({ date: today() }), refetchInterval: 60_000 });
  const log = useQuery({ queryKey: ['visits', date], queryFn: () => visitsApi.list({ date }) });

  const checkIn = useApiMutation((c: Client) => visitsApi.checkIn(c.id), {
    invalidate: [['visits'], ['clients'], ['dashboard']],
    silentError: true,
  });
  const checkOut = useApiMutation((v: Visit) => visitsApi.checkOut(v.id), {
    invalidate: [['visits'], ['dashboard']],
    success: (_d, v) => `${v.client_name}: вихід зареєстровано`,
  });

  async function doCheckIn(c: Client) {
    try {
      const v = await checkIn.mutateAsync(c);
      setLastResult({ tone: 'success', title: `${c.full_name} — прихід о ${fmt.time(v.check_in_at)}`, text: 'Відвідування зараховано.' });
      setSearch('');
      document.getElementById('checkin-search')?.focus();
    } catch (e) {
      setLastResult({ tone: 'danger', title: `${c.full_name}: прохід не дозволено`, text: errorMessage(e) });
    }
  }

  const inside = (todayVisits.data ?? []).filter((v) => !v.check_out_at);

  return (
    <>
      <PageHeader title="Відвідування" description="Швидка реєстрація приходу, хто зараз у клубі та журнал відвідувань." />
      <div className="checkin">
        <Card title="Реєстрація приходу" subtitle="Знайдіть клієнта за імʼям або телефоном і відмітьте прихід.">
          <div className="stack stack--sm">
            <Field label="Клієнт">
              <SearchInput
                id="checkin-search"
                placeholder="Наприклад, Коваленко або 067"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-controls="checkin-results"
              />
            </Field>
            <div aria-live="polite" role="status">
              {lastResult && (
                <Callout tone={lastResult.tone} title={lastResult.title}>
                  {lastResult.text}
                </Callout>
              )}
            </div>
            <div id="checkin-results">
              {term.length < 2 ? (
                <p className="caption">Введіть щонайменше 2 символи.</p>
              ) : found.isPending ? (
                <LoadingState label="Шукаємо…" />
              ) : found.isError ? (
                <ErrorState error={found.error} onRetry={() => found.refetch()} />
              ) : found.data.length === 0 ? (
                <EmptyState icon="search" title="Нікого не знайдено" text={`За запитом «${term}» клієнтів немає.`} />
              ) : (
                <ul className="result-list" aria-label="Знайдені клієнти">
                  {found.data.slice(0, 8).map((c) => (
                    <li key={c.id} className="result-item">
                      <span className="avatar" aria-hidden="true">
                        {initials(c.full_name)}
                      </span>
                      <div className="result-item__main">
                        <Link to={`/admin/clients/${c.id}`} className="cell-main">
                          {c.full_name}
                        </Link>
                        <div className="caption num">{c.phone}</div>
                        <MembershipSummary m={c.active_membership} />
                      </div>
                      <Button
                        variant="primary"
                        size="sm"
                        icon="check"
                        loading={checkIn.isPending && checkIn.variables?.id === c.id}
                        onClick={() => doCheckIn(c)}
                        aria-label={`Відмітити прихід: ${c.full_name}`}
                      >
                        Прихід
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </Card>

        <Card
          title="Зараз у клубі"
          subtitle={todayVisits.data ? plural(inside.length, ['відвідувач', 'відвідувачі', 'відвідувачів']) : undefined}
          flush
        >
          <div style={{ padding: '0 var(--space-5)' }}>
            <QueryView
              query={todayVisits}
              isEmpty={() => inside.length === 0}
              empty={<EmptyState icon="door" title="У клубі нікого немає" text="Тут зʼявляться клієнти після реєстрації приходу." />}
            >
              {() => (
                <ul className="list">
                  {inside.map((v) => (
                    <li key={v.id}>
                      <span className="avatar" aria-hidden="true">
                        {initials(v.client_name)}
                      </span>
                      <div className="list__main">
                        <p className="list__title">{v.client_name}</p>
                        <p className="list__meta num">з {fmt.time(v.check_in_at)}</p>
                      </div>
                      <Button size="sm" icon="logout" loading={checkOut.isPending && checkOut.variables?.id === v.id} onClick={() => checkOut.mutate(v)} aria-label={`Відмітити вихід: ${v.client_name}`}>
                        Вихід
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </QueryView>
          </div>
        </Card>
      </div>

      <div style={{ marginTop: 'var(--space-6)' }}>
        <Card
          flush
          title="Журнал відвідувань"
          actions={
            <Field label="Дата">
              <Input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value || today())} />
            </Field>
          }
        >
          <QueryView query={log} empty={<EmptyState icon="calendar" title="Відвідувань не було" text={`За ${fmt.date(date)} записів немає.`} />}>
            {(rows) => (
              <VisitsTable
                caption={`Журнал відвідувань за ${fmt.date(date)}`}
                rows={[...rows].sort(byDateDesc((v) => v.check_in_at))}
                showClient
                actions={(v) =>
                  !v.check_out_at ? (
                    <Button size="sm" variant="ghost" onClick={() => checkOut.mutate(v)} aria-label={`Відмітити вихід: ${v.client_name}`}>
                      Відмітити вихід
                    </Button>
                  ) : null
                }
              />
            )}
          </QueryView>
        </Card>
      </div>
    </>
  );
}
