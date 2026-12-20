import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { membershipsApi } from '../../../api/endpoints';
import type { MembershipStatus } from '../../../api/types';
import { Button } from '../../../components/ui/Button';
import { Card, EmptyState, PageHeader, QueryView } from '../../../components/ui/Display';
import { Field, SearchInput, Select } from '../../../components/ui/Field';
import { MembershipsTable, byDateDesc } from '../../../components/DataTables';
import { usePageTitle } from '../../../lib/hooks';
import { labels } from '../../../lib/format';
import { MembershipActions } from './MembershipActions';
import { SellMembershipDialog } from './SellMembershipDialog';

export function MembershipsPage() {
  usePageTitle('Абонементи');
  const [status, setStatus] = useState<MembershipStatus | ''>('active');
  const [search, setSearch] = useState('');
  const [sellOpen, setSellOpen] = useState(false);
  const q = useQuery({ queryKey: ['memberships', { status }], queryFn: () => membershipsApi.list({ status }), placeholderData: (p) => p });

  const filter = useMemo(() => search.trim().toLowerCase(), [search]);

  return (
    <>
      <PageHeader
        title="Абонементи"
        description="Продаж, заморожування та скасування абонементів."
        actions={
          <Button variant="primary" icon="plus" onClick={() => setSellOpen(true)}>
            Продати абонемент
          </Button>
        }
      />
      <div className="toolbar" role="search" aria-label="Фільтри абонементів">
        <Field label="Статус">
          <Select value={status} onChange={(e) => setStatus(e.target.value as MembershipStatus | '')}>
            <option value="">Усі статуси</option>
            {(Object.keys(labels.membershipStatus) as MembershipStatus[]).map((s) => (
              <option key={s} value={s}>
                {labels.membershipStatus[s]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Клієнт або тариф">
          <SearchInput placeholder="Почніть вводити імʼя" value={search} onChange={(e) => setSearch(e.target.value)} />
        </Field>
      </div>
      <Card flush as="div">
        <QueryView
          query={q}
          isEmpty={(rows) => !rows.some((m) => !filter || `${m.client_name} ${m.tariff_name}`.toLowerCase().includes(filter))}
          empty={
            filter || status ? (
              <EmptyState
                icon="search"
                title="Абонементів не знайдено"
                text="Змініть статус або пошуковий запит."
                action={
                  <Button
                    onClick={() => {
                      setStatus('');
                      setSearch('');
                    }}
                  >
                    Скинути фільтри
                  </Button>
                }
              />
            ) : (
              <EmptyState icon="card" title="Абонементів ще немає" text="Продайте перший абонемент клієнту." />
            )
          }
        >
          {(rows) => (
            <MembershipsTable
              caption="Абонементи"
              rows={rows
                .filter((m) => !filter || `${m.client_name} ${m.tariff_name}`.toLowerCase().includes(filter))
                .sort(byDateDesc((m) => m.start_date))}
              showClient={(m) => (
                <Link to={`/admin/clients/${m.client_id}`} className="cell-main">
                  {m.client_name}
                </Link>
              )}
              actions={(m) => <MembershipActions m={m} />}
            />
          )}
        </QueryView>
      </Card>
      <SellMembershipDialog open={sellOpen} onClose={() => setSellOpen(false)} />
    </>
  );
}
