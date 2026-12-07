import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingsApi, meApi } from '../../api/endpoints';
import type { Booking, Client } from '../../api/types';
import { ApiError, errorMessage } from '../../api/client';
import { Button, ButtonLink } from '../../components/ui/Button';
import { Badge, Card, EmptyState, PageHeader, QueryView } from '../../components/ui/Display';
import { ConfirmDialog } from '../../components/ui/Dialog';
import { Field, FormAlert, Input, focusFirstInvalid } from '../../components/ui/Field';
import { Segmented } from '../../components/ui/Tabs';
import { useToast } from '../../components/ui/Toast';
import { BookingsTable, VisitsTable, byDateDesc } from '../../components/DataTables';
import { useApiMutation } from '../../lib/mutations';
import { usePageTitle } from '../../lib/hooks';
import { fmt, label, labels, parseDate, plural, today } from '../../lib/format';
import { hasErrors, validatePhone } from '../../lib/validation';

/* ---------------- My bookings ---------------- */
export function ClientBookingsPage() {
  usePageTitle('Мої записи');
  const q = useQuery({ queryKey: ['me', 'bookings'], queryFn: meApi.bookings });
  const [show, setShow] = useState<'upcoming' | 'past'>('upcoming');
  const [toCancel, setToCancel] = useState<Booking | null>(null);
  const cancel = useApiMutation((b: Booking) => bookingsApi.cancel(b.id), {
    invalidate: [['me'], ['sessions']],
    success: (_d, b) => `Запис на «${b.session_title}» скасовано`,
    silentError: true,
  });
  const now = new Date();
  const filter = (b: Booking) => (show === 'upcoming' ? parseDate(b.session_start_at) >= now && b.status === 'booked' : !(parseDate(b.session_start_at) >= now && b.status === 'booked'));

  return (
    <>
      <PageHeader
        title="Мої записи"
        description="Заняття, на які ви записані, та історія."
        actions={
          <ButtonLink to="/client/schedule" variant="primary" icon="calendar">
            Записатися на заняття
          </ButtonLink>
        }
      />
      <div className="toolbar">
        <Segmented
          label="Які записи показати"
          value={show}
          onChange={setShow}
          options={[
            { value: 'upcoming', label: 'Майбутні' },
            { value: 'past', label: 'Минулі та скасовані' },
          ]}
        />
      </div>
      <Card flush as="div">
        <QueryView
          query={q}
          isEmpty={(rows) => !rows.some(filter)}
          empty={
            show === 'upcoming' ? (
              <EmptyState
                icon="calendar"
                title="Майбутніх записів немає"
                text="Оберіть заняття в розкладі й запишіться."
                action={<ButtonLink to="/client/schedule">Відкрити розклад</ButtonLink>}
              />
            ) : (
              <EmptyState icon="list" title="Історія записів порожня" />
            )
          }
        >
          {(rows) => (
            <BookingsTable
              caption={show === 'upcoming' ? 'Майбутні записи' : 'Минулі та скасовані записи'}
              rows={rows.filter(filter).sort(show === 'upcoming' ? (a, b) => a.session_start_at.localeCompare(b.session_start_at) : byDateDesc((b) => b.session_start_at))}
              actions={(b) =>
                show === 'upcoming' ? (
                  <Button size="sm" variant="danger-ghost" onClick={() => setToCancel(b)} aria-label={`Скасувати запис на ${b.session_title}`}>
                    Скасувати
                  </Button>
                ) : null
              }
            />
          )}
        </QueryView>
      </Card>
      <ConfirmDialog
        open={!!toCancel}
        title={`Скасувати запис на «${toCancel?.session_title ?? ''}»?`}
        message={toCancel ? `${fmt.dateTime(toCancel.session_start_at)}, тренер ${toCancel.trainer_name}. Ваше місце звільниться для інших.` : ''}
        confirmLabel="Скасувати запис"
        onConfirm={() => cancel.mutateAsync(toCancel!)}
        onClose={() => setToCancel(null)}
      />
    </>
  );
}

/* ---------------- My visits ---------------- */
export function ClientVisitsPage() {
  usePageTitle('Мої відвідування');
  const q = useQuery({ queryKey: ['me', 'visits'], queryFn: meApi.visits });
  const monthAgo = new Date();
  monthAgo.setDate(monthAgo.getDate() - 30);
  return (
    <>
      <PageHeader title="Мої відвідування" description="Історія ваших приходів до клубу." />
      {q.data && q.data.length > 0 && (
        <div className="kpi-grid" style={{ marginBottom: 'var(--space-6)' }}>
          <div className="card kpi">
            <span className="kpi__label">За останні 30 днів</span>
            <span className="kpi__value">{q.data.filter((v) => parseDate(v.check_in_at) >= monthAgo).length}</span>
          </div>
          <div className="card kpi">
            <span className="kpi__label">Усього відвідувань</span>
            <span className="kpi__value">{q.data.length}</span>
          </div>
        </div>
      )}
      <Card flush as="div">
        <QueryView query={q} empty={<EmptyState icon="door" title="Відвідувань ще не було" text="Кожен ваш прихід до клубу зʼявиться тут." />}>
          {(rows) => <VisitsTable caption="Мої відвідування" rows={[...rows].sort(byDateDesc((v) => v.check_in_at))} />}
        </QueryView>
      </Card>
    </>
  );
}

/* ---------------- Notifications ---------------- */
export function ClientNotificationsPage() {
  usePageTitle('Сповіщення');
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['me', 'notifications'], queryFn: meApi.notifications });
  const [busyId, setBusyId] = useState<number | null>(null);
  const unread = (q.data ?? []).filter((n) => !n.is_read);

  async function markRead(ids: number[]) {
    setBusyId(ids.length === 1 ? ids[0] : -1);
    try {
      await Promise.all(ids.map((id) => meApi.markRead(id)));
      qc.invalidateQueries({ queryKey: ['me', 'notifications'] });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Сповіщення"
        description={q.data ? (unread.length ? `Непрочитаних: ${unread.length}` : 'Усі сповіщення прочитано') : undefined}
        actions={
          unread.length > 1 ? (
            <Button icon="check" loading={busyId === -1} onClick={() => markRead(unread.map((n) => n.id))}>
              Позначити всі прочитаними
            </Button>
          ) : undefined
        }
      />
      <Card flush as="div">
        <div style={{ padding: '0 var(--space-5)' }}>
          <QueryView query={q} empty={<EmptyState icon="bell" title="Сповіщень немає" text="Тут зʼявляться нагадування про абонемент і зміни в розкладі." />}>
            {(rows) => (
              <ul className="list">
                {[...rows]
                  .sort((a, b) => b.created_at.localeCompare(a.created_at))
                  .map((n) => (
                    <li key={n.id} className="notif" data-read={n.is_read}>
                      <span className="notif__dot" aria-hidden="true" />
                      <div className="list__main">
                        <p style={{ fontWeight: n.is_read ? 400 : 600 }}>
                          {!n.is_read && <span className="visually-hidden">Непрочитане: </span>}
                          {n.message}
                        </p>
                        <p className="list__meta">
                          <Badge plain tone={n.kind === 'membership_expired' ? 'danger' : n.kind === 'membership_expiring' ? 'warning' : 'neutral'}>
                            {label(labels.notificationKind, n.kind)}
                          </Badge>{' '}
                          · {fmt.dateTime(n.created_at)}
                        </p>
                      </div>
                      {!n.is_read && (
                        <Button size="sm" variant="ghost" loading={busyId === n.id} onClick={() => markRead([n.id])} aria-label={`Позначити як прочитано: ${n.message}`}>
                          Прочитано
                        </Button>
                      )}
                    </li>
                  ))}
              </ul>
            )}
          </QueryView>
        </div>
      </Card>
    </>
  );
}

/* ---------------- Profile ---------------- */
function ProfileForm({ client }: { client: Client }) {
  const qc = useQueryClient();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState({ full_name: client.full_name, phone: client.phone, birth_date: client.birth_date ?? '' });
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setForm({ full_name: client.full_name, phone: client.phone, birth_date: client.birth_date ?? '' }), [client]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const errs = {
      full_name: form.full_name.trim() ? undefined : 'Введіть прізвище та імʼя',
      phone: validatePhone(form.phone),
      birth_date: form.birth_date && form.birth_date >= today() ? 'Дата народження має бути в минулому' : undefined,
    };
    setErrors(errs);
    setFormError(null);
    if (hasErrors(errs)) return focusFirstInvalid(formRef.current);
    setBusy(true);
    try {
      const saved = await meApi.updateClient({ full_name: form.full_name.trim(), phone: form.phone.trim(), birth_date: form.birth_date || null });
      qc.setQueryData(['me', 'client'], saved);
      toast.success('Профіль збережено');
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors);
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form ref={formRef} className="form" onSubmit={onSubmit} noValidate>
      <FormAlert message={formError} />
      <Field label="Прізвище та імʼя" error={errors.full_name} required>
        <Input autoComplete="name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
      </Field>
      <div className="form-grid">
        <Field label="Телефон" error={errors.phone} required>
          <Input type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </Field>
        <Field label="Дата народження" error={errors.birth_date}>
          <Input type="date" autoComplete="bday" max={today()} value={form.birth_date} onChange={(e) => setForm({ ...form, birth_date: e.target.value })} />
        </Field>
      </div>
      <Field label="Email" hint="Email використовується для входу. Щоб змінити його, зверніться на рецепцію.">
        <Input type="email" value={client.email ?? ''} readOnly />
      </Field>
      <div className="form-actions" style={{ justifyContent: 'flex-start' }}>
        <Button type="submit" variant="primary" loading={busy}>
          Зберегти профіль
        </Button>
      </div>
    </form>
  );
}

export function ClientProfilePage() {
  usePageTitle('Профіль');
  const q = useQuery({ queryKey: ['me', 'client'], queryFn: meApi.client });
  return (
    <>
      <PageHeader title="Профіль" description={q.data ? `У клубі з ${fmt.date(q.data.created_at)}${q.data.age != null ? ` · ${plural(q.data.age, ['рік', 'роки', 'років'])}` : ''}` : undefined} />
      <div style={{ maxWidth: '36rem' }}>
        <Card>
          <QueryView query={q}>{(c) => <ProfileForm client={c} />}</QueryView>
        </Card>
      </div>
    </>
  );
}
