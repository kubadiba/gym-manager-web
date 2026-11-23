import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Dialog } from '../../../components/ui/Dialog';
import { Button } from '../../../components/ui/Button';
import { Field, FormAlert, Input, Textarea, focusFirstInvalid } from '../../../components/ui/Field';
import { useToast } from '../../../components/ui/Toast';
import { clientsApi } from '../../../api/endpoints';
import { ApiError, errorMessage } from '../../../api/client';
import type { Client } from '../../../api/types';
import { today } from '../../../lib/format';
import { hasErrors, orNull, validateEmail, validatePhone } from '../../../lib/validation';

type Form = { full_name: string; birth_date: string; phone: string; email: string; notes: string };
type Errors = Partial<Record<keyof Form, string>>;

const empty: Form = { full_name: '', birth_date: '', phone: '', email: '', notes: '' };

export function ClientFormDialog({
  open,
  client,
  onClose,
  onSaved,
}: {
  open: boolean;
  client?: Client | null;
  onClose: () => void;
  onSaved?: (c: Client) => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState<Form>(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setFormError(null);
    setForm(
      client
        ? {
            full_name: client.full_name,
            birth_date: client.birth_date ?? '',
            phone: client.phone ?? '',
            email: client.email ?? '',
            notes: client.notes ?? '',
          }
        : empty,
    );
  }, [open, client]);

  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    const e: Errors = {
      full_name: form.full_name.trim() ? undefined : 'Введіть ПІБ клієнта',
      phone: validatePhone(form.phone),
      email: validateEmail(form.email),
      birth_date: form.birth_date && form.birth_date >= today() ? 'Дата народження має бути в минулому' : undefined,
    };
    setErrors(e);
    setFormError(null);
    if (hasErrors(e)) return focusFirstInvalid(formRef.current);
    setBusy(true);
    try {
      const body = {
        full_name: form.full_name.trim(),
        birth_date: form.birth_date || null,
        phone: form.phone.trim(),
        email: orNull(form.email),
        notes: orNull(form.notes),
      };
      const saved = client ? await clientsApi.update(client.id, body) : await clientsApi.create(body);
      qc.invalidateQueries({ queryKey: ['clients'] });
      toast.success(client ? 'Дані клієнта збережено' : `Клієнта «${saved.full_name}» додано`);
      onSaved?.(saved);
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
      title={client ? 'Редагувати клієнта' : 'Новий клієнт'}
      footer={
        <>
          <Button onClick={onClose}>Скасувати</Button>
          <Button variant="primary" type="submit" form="client-form" loading={busy}>
            {client ? 'Зберегти зміни' : 'Додати клієнта'}
          </Button>
        </>
      }
    >
      <form id="client-form" ref={formRef} className="form" onSubmit={onSubmit} noValidate>
        <FormAlert message={formError} />
        <Field label="ПІБ" error={errors.full_name} required>
          <Input name="full_name" autoComplete="off" placeholder="Коваленко Олена Петрівна" value={form.full_name} onChange={set('full_name')} />
        </Field>
        <div className="form-grid">
          <Field label="Телефон" error={errors.phone} required>
            <Input type="tel" name="phone" inputMode="tel" autoComplete="off" placeholder="+380 67 123 45 67" value={form.phone} onChange={set('phone')} />
          </Field>
          <Field label="Дата народження" error={errors.birth_date}>
            <Input type="date" name="birth_date" max={today()} value={form.birth_date} onChange={set('birth_date')} />
          </Field>
        </div>
        <Field label="Email" error={errors.email}>
          <Input type="email" name="email" inputMode="email" autoComplete="off" placeholder="name@example.com" value={form.email} onChange={set('email')} />
        </Field>
        <Field label="Нотатки" error={errors.notes} hint="Цілі, обмеження за здоровʼям, побажання">
          <Textarea name="notes" rows={3} value={form.notes} onChange={set('notes')} />
        </Field>
      </form>
    </Dialog>
  );
}
