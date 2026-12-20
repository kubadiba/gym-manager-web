import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { clientsApi } from '../../../api/endpoints';
import type { Client } from '../../../api/types';
import { Button } from '../../../components/ui/Button';
import { Card, EmptyState, PageHeader, QueryView, Table } from '../../../components/ui/Display';
import { Field, SearchInput, Select } from '../../../components/ui/Field';
import { ConfirmDialog } from '../../../components/ui/Dialog';
import { MembershipSummary } from '../../../components/StatusBadges';
import { useApiMutation } from '../../../lib/mutations';
import { useDebounced, usePageTitle } from '../../../lib/hooks';
import { fmt, plural } from '../../../lib/format';
import { ClientFormDialog } from './ClientFormDialog';

type StatusFilter = '' | 'active' | 'expired' | 'none';

export function ClientsPage() {
  usePageTitle('Клієнти');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('');
  const debounced = useDebounced(search.trim());
  const q = useQuery({
    queryKey: ['clients', { search: debounced, status }],
    queryFn: () => clientsApi.list({ search: debounced, status }),
    placeholderData: (prev) => prev,
  });

  const [editing, setEditing] = useState<Client | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Client | null>(null);
  const del = useApiMutation((c: Client) => clientsApi.remove(c.id), {
    invalidate: [['clients'], ['dashboard']],
    success: (_d, c) => `Клієнта «${c.full_name}» видалено`,
    silentError: true,
  });

  const filtered = !!debounced || !!status;

  return (
    <>
      <PageHeader
        title="Клієнти"
        description="Облік клієнтів клубу, їхніх абонементів та останніх відвідувань."
        actions={
          <Button
            variant="primary"
            icon="plus"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            Додати клієнта
          </Button>
        }
      />

      <div className="toolbar" role="search" aria-label="Фільтри клієнтів">
        <Field label="Пошук">
          <SearchInput placeholder="ПІБ, телефон або email" value={search} onChange={(e) => setSearch(e.target.value)} />
        </Field>
        <Field label="Абонемент">
          <Select value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
            <option value="">Усі клієнти</option>
            <option value="active">З активним абонементом</option>
            <option value="expired">Абонемент завершився</option>
            <option value="none">Без абонемента</option>
          </Select>
        </Field>
      </div>

      <Card flush as="div">
        <QueryView
          query={q}
          loadingLabel="Завантажуємо клієнтів…"
          empty={
            filtered ? (
              <EmptyState
                icon="search"
                title="Нікого не знайдено"
                text={debounced ? `За запитом «${debounced}» клієнтів немає.` : 'За цим фільтром клієнтів немає.'}
                action={
                  <Button
                    onClick={() => {
                      setSearch('');
                      setStatus('');
                    }}
                  >
                    Скинути фільтри
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon="users"
                title="Клієнтів ще немає"
                text="Додайте першого клієнта, щоб продати йому абонемент і відмічати відвідування."
                action={
                  <Button variant="primary" icon="plus" onClick={() => setFormOpen(true)}>
                    Додати клієнта
                  </Button>
                }
              />
            )
          }
        >
          {(list) => (
            <>
              <p className="visually-hidden" role="status">
                Знайдено {plural(list.length, ['клієнта', 'клієнти', 'клієнтів'])}
              </p>
              <Table caption="Список клієнтів">
                <thead>
                  <tr>
                    <th scope="col">Клієнт</th>
                    <th scope="col">Телефон</th>
                    <th scope="col" className="num">
                      Вік
                    </th>
                    <th scope="col">Абонемент</th>
                    <th scope="col">Останній візит</th>
                    <th scope="col">
                      <span className="visually-hidden">Дії</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <Link to={`/admin/clients/${c.id}`} className="cell-main">
                          {c.full_name}
                        </Link>
                        {c.email && <span className="cell-sub">{c.email}</span>}
                      </td>
                      <td className="nowrap num">{c.phone}</td>
                      <td className="num">{c.age ?? '—'}</td>
                      <td>
                        <MembershipSummary m={c.active_membership} />
                      </td>
                      <td className="nowrap">{fmt.dateTime(c.last_visit_at)}</td>
                      <td className="actions">
                        <span className="actions-inner">
                          <Button
                            variant="ghost"
                            size="sm"
                            icon="edit"
                            aria-label={`Редагувати: ${c.full_name}`}
                            title="Редагувати"
                            onClick={() => {
                              setEditing(c);
                              setFormOpen(true);
                            }}
                          />
                          <Button
                            variant="danger-ghost"
                            size="sm"
                            icon="trash"
                            aria-label={`Видалити: ${c.full_name}`}
                            title="Видалити"
                            onClick={() => setToDelete(c)}
                          />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </>
          )}
        </QueryView>
      </Card>

      <ClientFormDialog open={formOpen} client={editing} onClose={() => setFormOpen(false)} />
      <ConfirmDialog
        open={!!toDelete}
        title={`Видалити клієнта «${toDelete?.full_name ?? ''}»?`}
        message="Буде видалено картку клієнта разом з історією абонементів, відвідувань і записів. Відновити її не вийде."
        confirmLabel="Видалити клієнта"
        onConfirm={() => del.mutateAsync(toDelete!)}
        onClose={() => setToDelete(null)}
      />
    </>
  );
}
