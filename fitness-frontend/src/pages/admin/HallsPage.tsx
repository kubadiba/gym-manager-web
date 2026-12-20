import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { hallsApi } from '../../api/endpoints';
import { ApiError, errorMessage } from '../../api/client';
import type { Hall } from '../../api/types';
import { Button } from '../../components/ui/Button';
import { Badge, Card, EmptyState, PageHeader, QueryView, Table } from '../../components/ui/Display';
import { ConfirmDialog, Dialog } from '../../components/ui/Dialog';
import { Field, FormAlert, Input, Textarea, focusFirstInvalid } from '../../components/ui/Field';
import { useToast } from '../../components/ui/Toast';
import { useApiMutation } from '../../lib/mutations';
import { usePageTitle } from '../../lib/hooks';
import { hasErrors } from '../../lib/validation';

type Form = { name: string; capacity: string; description: string; is_active: boolean };
type Errors = Partial<Record<'name' | 'capacity' | 'description', string>>;

function HallDialog({ open, hall, onClose }: { open: boolean; hall: Hall | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState<Form>({ name: '', capacity: '', description: '', is_active: true });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setFormError(null);
    setForm(
      hall
        ? { name: hall.name, capacity: String(hall.capacity), description: hall.description ?? '', is_active: hall.is_active }
        : { name: '', capacity: '20', description: '', is_active: true },
    );
  }, [open, hall]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const cap = Number(form.capacity);
    const errs: Errors = {
      name: form.name.trim() ? undefined : 'Введіть назву залу',
      capacity: Number.isInteger(cap) && cap > 0 ? undefined : 'Вкажіть місткість — ціле число більше нуля',
    };
    setErrors(errs);
    setFormError(null);
    if (hasErrors(errs)) return focusFirstInvalid(formRef.current);
    setBusy(true);
    try {
      const body = { name: form.name.trim(), capacity: cap, description: form.description.trim(), is_active: form.is_active };
      if (hall) await hallsApi.update(hall.id, body);
      else await hallsApi.create(body);
      qc.invalidateQueries({ queryKey: ['halls'] });
      toast.success(hall ? 'Зал збережено' : `Зал «${body.name}» додано`);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors as Errors);
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={hall ? 'Редагувати зал' : 'Новий зал'}
      footer={
        <>
          <Button onClick={onClose}>Скасувати</Button>
          <Button variant="primary" type="submit" form="hall-form" loading={busy}>
            {hall ? 'Зберегти зміни' : 'Додати зал'}
          </Button>
        </>
      }
    >
      <form id="hall-form" ref={formRef} className="form" onSubmit={onSubmit} noValidate>
        <FormAlert message={formError} />
        <Field label="Назва" error={errors.name} required>
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Зал групових програм" />
        </Field>
        <Field label="Місткість, осіб" error={errors.capacity} required>
          <Input type="number" inputMode="numeric" min={1} value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} />
        </Field>
        <Field label="Опис" error={errors.description}>
          <Textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </Field>
        <label className="checkbox">
          <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
          Зал доступний для занять
        </label>
      </form>
    </Dialog>
  );
}

export function HallsPage() {
  usePageTitle('Зали');
  const q = useQuery({ queryKey: ['halls'], queryFn: hallsApi.list });
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Hall | null>(null);
  const [toDelete, setToDelete] = useState<Hall | null>(null);
  const del = useApiMutation((h: Hall) => hallsApi.remove(h.id), {
    invalidate: [['halls']],
    success: (_d, h) => `Зал «${h.name}» закрито`,
    silentError: true,
  });

  const openNew = () => {
    setEditing(null);
    setOpen(true);
  };

  return (
    <>
      <PageHeader
        title="Зали"
        description="Приміщення клубу, де проводяться заняття. Місткість обмежує кількість записів."
        actions={
          <Button variant="primary" icon="plus" onClick={openNew}>
            Додати зал
          </Button>
        }
      />
      <Card flush as="div">
        <QueryView
          query={q}
          empty={
            <EmptyState
              icon="building"
              title="Залів ще немає"
              text="Додайте зал, щоб планувати в ньому заняття."
              action={
                <Button variant="primary" icon="plus" onClick={openNew}>
                  Додати зал
                </Button>
              }
            />
          }
        >
          {(rows) => (
            <Table caption="Зали клубу">
              <thead>
                <tr>
                  <th scope="col">Назва</th>
                  <th scope="col" className="num">
                    Місткість
                  </th>
                  <th scope="col">Опис</th>
                  <th scope="col">Стан</th>
                  <th scope="col">
                    <span className="visually-hidden">Дії</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((h) => (
                  <tr key={h.id}>
                    <td className="cell-main">{h.name}</td>
                    <td className="num">{h.capacity}</td>
                    <td className="muted">{h.description || '—'}</td>
                    <td>{h.is_active ? <Badge tone="success">Доступний</Badge> : <Badge>Закритий</Badge>}</td>
                    <td className="actions">
                      <span className="actions-inner">
                        <Button
                          variant="ghost"
                          size="sm"
                          icon="edit"
                          title="Редагувати"
                          aria-label={`Редагувати зал ${h.name}`}
                          onClick={() => {
                            setEditing(h);
                            setOpen(true);
                          }}
                        />
                        {h.is_active && (
                          <Button variant="danger-ghost" size="sm" icon="ban" title="Закрити зал" aria-label={`Закрити зал ${h.name}`} onClick={() => setToDelete(h)} />
                        )}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </QueryView>
      </Card>
      <HallDialog open={open} hall={editing} onClose={() => setOpen(false)} />
      <ConfirmDialog
        open={!!toDelete}
        title={`Закрити зал «${toDelete?.name ?? ""}»?`}
        message="Зал стане недоступним для нових занять. Уже заплановані заняття та історія збережуться; відкрити зал знову можна в редагуванні."
        confirmLabel="Закрити зал"
        onConfirm={() => del.mutateAsync(toDelete!)}
        onClose={() => setToDelete(null)}
      />
    </>
  );
}
