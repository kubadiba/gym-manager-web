import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Dialog } from '../../../components/ui/Dialog';
import { Button } from '../../../components/ui/Button';
import { Field, FormAlert, Input, Textarea, focusFirstInvalid } from '../../../components/ui/Field';
import { useToast } from '../../../components/ui/Toast';
import { trainersApi } from '../../../api/endpoints';
import { ApiError, errorMessage } from '../../../api/client';
import type { Trainer, TrainerInput } from '../../../api/types';
import { hasErrors, orNull, validateEmail, validatePhone } from '../../../lib/validation';

type Form = { full_name: string; specialization: string; phone: string; email: string; bio: string; password: string };
type Errors = Partial<Record<keyof Form, string>>;
const empty: Form = { full_name: '', specialization: '', phone: '', email: '', bio: '', password: '' };

export function TrainerFormDialog({ open, trainer, onClose }: { open: boolean; trainer?: Trainer | null; onClose: () => void }) {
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
      trainer
        ? {
            full_name: trainer.full_name,
            specialization: trainer.specialization,
            phone: trainer.phone ?? '',
            email: trainer.email ?? '',
            bio: trainer.bio ?? '',
            password: '',
          }
        : empty,
    );
  }, [open, trainer]);

  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    const e: Errors = {
      full_name: form.full_name.trim() ? undefined : 'Введіть ПІБ тренера',
      specialization: form.specialization.trim() ? undefined : 'Вкажіть спеціалізацію',
      phone: validatePhone(form.phone),
      email: validateEmail(form.email, !!form.password),
      password: form.password && form.password.length < 6 ? 'Пароль має містити щонайменше 6 символів' : undefined,
    };
    setErrors(e);
    setFormError(null);
    if (hasErrors(e)) return focusFirstInvalid(formRef.current);
    setBusy(true);
    try {
      const body: TrainerInput = {
        full_name: form.full_name.trim(),
        specialization: form.specialization.trim(),
        phone: form.phone.trim(),
        email: orNull(form.email),
        bio: orNull(form.bio),
      };
      if (!trainer && form.password) body.password = form.password;
      const saved = trainer ? await trainersApi.update(trainer.id, body) : await trainersApi.create(body);
      qc.invalidateQueries({ queryKey: ['trainers'] });
      toast.success(trainer ? 'Профіль тренера збережено' : `Тренера «${saved.full_name}» додано`);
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
      title={trainer ? 'Редагувати тренера' : 'Новий тренер'}
      footer={
        <>
          <Button onClick={onClose}>Скасувати</Button>
          <Button variant="primary" type="submit" form="trainer-form" loading={busy}>
            {trainer ? 'Зберегти зміни' : 'Додати тренера'}
          </Button>
        </>
      }
    >
      <form id="trainer-form" ref={formRef} className="form" onSubmit={onSubmit} noValidate>
        <FormAlert message={formError} />
        <Field label="ПІБ" error={errors.full_name} required>
          <Input value={form.full_name} onChange={set('full_name')} autoComplete="off" placeholder="Мельник Андрій Олегович" />
        </Field>
        <Field label="Спеціалізація" error={errors.specialization} required>
          <Input value={form.specialization} onChange={set('specialization')} placeholder="Силові тренування, функціональний тренінг" />
        </Field>
        <div className="form-grid">
          <Field label="Телефон" error={errors.phone} required>
            <Input type="tel" inputMode="tel" value={form.phone} onChange={set('phone')} placeholder="+380 50 123 45 67" />
          </Field>
          <Field label="Email" error={errors.email}>
            <Input type="email" inputMode="email" value={form.email} onChange={set('email')} placeholder="trainer@example.com" />
          </Field>
        </div>
        <Field label="Про тренера" error={errors.bio}>
          <Textarea rows={3} value={form.bio} onChange={set('bio')} />
        </Field>
        {!trainer && (
          <Field
            label="Пароль для входу"
            error={errors.password}
            hint="Необовʼязково. Якщо вказати, тренер зможе входити в систему зі своїм email."
          >
            <Input type="password" autoComplete="new-password" value={form.password} onChange={set('password')} />
          </Field>
        )}
      </form>
    </Dialog>
  );
}
