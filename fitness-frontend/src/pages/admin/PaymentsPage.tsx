import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { paymentsApi } from '../../api/endpoints';
import { Badge, Card, EmptyState, PageHeader, QueryView, Table } from '../../components/ui/Display';
import { Field, Input } from '../../components/ui/Field';
import { usePageTitle } from '../../lib/hooks';
import { addDays, fmt, isoDate, labels, plural } from '../../lib/format';

export function PaymentsPage() {
  usePageTitle('Платежі');
  const now = new Date();
  const [from, setFrom] = useState(isoDate(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [to, setTo] = useState(isoDate(now));
  const invalid = from > to;
  const q = useQuery({
    queryKey: ['payments', from, to],
    queryFn: () => paymentsApi.list({ date_from: from, date_to: to }),
    enabled: !invalid,
    placeholderData: (p) => p,
  });
  const total = (q.data ?? []).reduce((s, p) => s + p.amount, 0);

  return (
    <>
      <PageHeader title="Платежі" description="Оплати абонементів та індивідуальних занять за обраний період." />
      <div className="toolbar" role="search" aria-label="Період">
        <Field label="З" error={invalid ? 'Початок періоду пізніше за кінець' : undefined}>
          <Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value || isoDate(addDays(now, -30)))} />
        </Field>
        <Field label="По">
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value || isoDate(now))} />
        </Field>
        <div className="toolbar__spacer" />
        {q.data && (
          <div className="kpi" aria-live="polite">
            <span className="kpi__label">Разом за період · {plural(q.data.length, ['платіж', 'платежі', 'платежів'])}</span>
            <span className="kpi__value" style={{ fontSize: 'var(--text-title)' }}>
              {fmt.money(total)}
            </span>
          </div>
        )}
      </div>
      <Card flush as="div">
        <QueryView query={q} empty={<EmptyState icon="wallet" title="Платежів за цей період немає" text="Змініть дати, щоб побачити інші платежі." />}>
          {(rows) => (
            <Table caption="Платежі">
              <thead>
                <tr>
                  <th scope="col">Дата</th>
                  <th scope="col">Клієнт</th>
                  <th scope="col">Призначення</th>
                  <th scope="col">Спосіб</th>
                  <th scope="col" className="num">
                    Сума
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...rows]
                  .sort((a, b) => b.paid_at.localeCompare(a.paid_at))
                  .map((p) => (
                    <tr key={p.id}>
                      <td className="nowrap num">{fmt.dateTime(p.paid_at)}</td>
                      <td>
                        <Link to={`/admin/clients/${p.client_id}`}>{p.client_name}</Link>
                      </td>
                      <td>{p.purpose}</td>
                      <td>
                        <Badge plain tone={p.method === 'online' ? 'accent' : 'neutral'}>
                          {labels.paymentMethod[p.method] ?? p.method}
                        </Badge>
                      </td>
                      <td className="num nowrap">{fmt.money(p.amount)}</td>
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
