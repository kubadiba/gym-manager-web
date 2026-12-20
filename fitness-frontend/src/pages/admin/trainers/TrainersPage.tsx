import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { trainersApi } from '../../../api/endpoints';
import type { Trainer } from '../../../api/types';
import { Button } from '../../../components/ui/Button';
import { Badge, EmptyState, PageHeader, QueryView } from '../../../components/ui/Display';
import { ConfirmDialog } from '../../../components/ui/Dialog';
import { Segmented } from '../../../components/ui/Tabs';
import { Icon } from '../../../components/Icon';
import { useApiMutation } from '../../../lib/mutations';
import { usePageTitle } from '../../../lib/hooks';
import { initials, WEEKDAYS_SHORT } from '../../../lib/format';
import { TrainerFormDialog } from './TrainerFormDialog';

export function TrainersPage() {
  usePageTitle('Тренери');
  const q = useQuery({ queryKey: ['trainers'], queryFn: trainersApi.list });
  const [show, setShow] = useState<'active' | 'all'>('active');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Trainer | null>(null);
  const [toDeactivate, setToDeactivate] = useState<Trainer | null>(null);
  const deactivate = useApiMutation((t: Trainer) => trainersApi.remove(t.id), {
    invalidate: [['trainers']],
    success: (_d, t) => `Тренера «${t.full_name}» деактивовано`,
    silentError: true,
  });

  return (
    <>
      <PageHeader
        title="Тренери"
        description="Профілі тренерів, спеціалізація та графік роботи."
        actions={
          <Button
            variant="primary"
            icon="plus"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            Додати тренера
          </Button>
        }
      />
      <div className="toolbar">
        <Segmented
          label="Показати тренерів"
          value={show}
          onChange={setShow}
          options={[
            { value: 'active', label: 'Активні' },
            { value: 'all', label: 'Усі, зокрема неактивні' },
          ]}
        />
      </div>
      <QueryView
        query={q}
        isEmpty={(list) => list.filter((t) => show === 'all' || t.is_active).length === 0}
        empty={
          <EmptyState
            icon="whistle"
            title="Тренерів ще немає"
            text="Додайте тренера, щоб планувати групові та індивідуальні заняття."
            action={
              <Button variant="primary" icon="plus" onClick={() => setFormOpen(true)}>
                Додати тренера
              </Button>
            }
          />
        }
      >
        {(list) => (
          <ul className="cards" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {list
              .filter((t) => show === 'all' || t.is_active)
              .map((t) => {
                const days = [...new Set(t.schedule.map((s) => s.weekday))].sort();
                return (
                  <li key={t.id} className="card tariff">
                    <div className="profile-head">
                      <span className="avatar avatar--lg" aria-hidden="true">
                        {initials(t.full_name)}
                      </span>
                      <div className="profile-head__text">
                        <h2 className="card__title">
                          <Link to={`/admin/trainers/${t.id}`}>{t.full_name}</Link>
                        </h2>
                        <p className="caption">{t.specialization}</p>
                      </div>
                    </div>
                    <div className="row">
                      {!t.is_active && <Badge tone="danger">Неактивний</Badge>}
                      <span className="caption">
                        <Icon name="clock" size={14} className="inline-icon" />{' '}
                        {days.length ? `Працює: ${days.map((d) => WEEKDAYS_SHORT[d]).join(', ')}` : 'Графік не задано'}
                      </span>
                    </div>
                    <p className="tariff__desc">{t.bio}</p>
                    <div className="row">
                      <Button
                        size="sm"
                        icon="edit"
                        onClick={() => {
                          setEditing(t);
                          setFormOpen(true);
                        }}
                        aria-label={`Редагувати: ${t.full_name}`}
                      >
                        Редагувати
                      </Button>
                      {t.is_active && (
                        <Button size="sm" variant="danger-ghost" onClick={() => setToDeactivate(t)} aria-label={`Деактивувати: ${t.full_name}`}>
                          Деактивувати
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
          </ul>
        )}
      </QueryView>
      <TrainerFormDialog open={formOpen} trainer={editing} onClose={() => setFormOpen(false)} />
      <ConfirmDialog
        open={!!toDeactivate}
        title={`Деактивувати тренера «${toDeactivate?.full_name ?? ''}»?`}
        message="Тренер зникне зі списку для планування нових занять. Історія занять збережеться."
        confirmLabel="Деактивувати тренера"
        onConfirm={() => deactivate.mutateAsync(toDeactivate!)}
        onClose={() => setToDeactivate(null)}
      />
    </>
  );
}
