import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { notificationsApi } from '../../api/endpoints';
import type { NotificationKind } from '../../api/types';
import { Button } from '../../components/ui/Button';
import { Badge, Card, EmptyState, PageHeader, QueryView, Table } from '../../components/ui/Display';
import { Field, Select } from '../../components/ui/Field';
import { useApiMutation } from '../../lib/mutations';
import { usePageTitle } from '../../lib/hooks';
import { fmt, label, labels, plural, type Tone } from '../../lib/format';

const kindTone: Record<string, Tone> = { membership_expiring: 'warning', membership_expired: 'danger', booking: 'accent', info: 'neutral' };

export function NotificationsPage() {
  usePageTitle('Сповіщення');
  const q = useQuery({ queryKey: ['notifications'], queryFn: () => notificationsApi.list() });
  const [kind, setKind] = useState<NotificationKind | ''>('');
  const run = useApiMutation(() => notificationsApi.runExpiryCheck(), {
    invalidate: [['notifications']],
    success: (r) => (r.created ? `Створено ${plural(r.created, ['сповіщення', 'сповіщення', 'сповіщень'])}` : 'Нових сповіщень не потрібно: усі клієнти вже повідомлені'),
  });

  return (
    <>
      <PageHeader
        title="Сповіщення"
        description="Автоматичні повідомлення клієнтам про закінчення абонемента та зміни в розкладі. Перевірка запускається щогодини."
        actions={
          <Button variant="primary" icon="refresh" loading={run.isPending} onClick={() => run.mutate(undefined)}>
            Перевірити терміни зараз
          </Button>
        }
      />
      <div className="toolbar">
        <Field label="Тип">
          <Select value={kind} onChange={(e) => setKind(e.target.value as NotificationKind | '')}>
            <option value="">Усі типи</option>
            {(Object.keys(labels.notificationKind) as NotificationKind[]).map((k) => (
              <option key={k} value={k}>
                {labels.notificationKind[k]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Card flush as="div">
        <QueryView
          query={q}
          isEmpty={(rows) => !rows.some((n) => !kind || n.kind === kind)}
          empty={
            <EmptyState
              icon="bell"
              title={kind ? 'Сповіщень цього типу немає' : 'Сповіщень ще немає'}
              text="Запустіть перевірку термінів, щоб повідомити клієнтів, чиї абонементи скоро закінчуються."
            />
          }
        >
          {(rows) => (
            <Table caption="Сповіщення клієнтам">
              <thead>
                <tr>
                  <th scope="col">Коли</th>
                  <th scope="col">Клієнт</th>
                  <th scope="col">Тип</th>
                  <th scope="col">Повідомлення</th>
                  <th scope="col">Канал</th>
                  <th scope="col">Прочитано</th>
                </tr>
              </thead>
              <tbody>
                {rows
                  .filter((n) => !kind || n.kind === kind)
                  .sort((a, b) => b.created_at.localeCompare(a.created_at))
                  .map((n) => (
                    <tr key={n.id}>
                      <td className="nowrap num">{fmt.dateTime(n.created_at)}</td>
                      <td>
                        <Link to={`/admin/clients/${n.client_id}`}>{n.client_name}</Link>
                      </td>
                      <td>
                        <Badge tone={kindTone[n.kind] ?? 'neutral'}>{label(labels.notificationKind, n.kind)}</Badge>
                      </td>
                      <td style={{ minWidth: '16rem' }}>{n.message}</td>
                      <td className="nowrap">{label(labels.channel, n.channel)}</td>
                      <td>{n.is_read ? 'Так' : <span className="muted">Ні</span>}</td>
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
