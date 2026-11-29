import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Dialog } from '../../../components/ui/Dialog';
import { Button } from '../../../components/ui/Button';
import { Field, FormAlert, Input, Select, focusFirstInvalid } from '../../../components/ui/Field';
import { useToast } from '../../../components/ui/Toast';
import { hallsApi, sessionsApi, trainersApi } from '../../../api/endpoints';
import { ApiError, errorMessage } from '../../../api/client';
import type { Session, SessionKind } from '../../../api/types';
import { isoDate, isoDateTime, parseDate, today, WEEKDAYS } from '../../../lib/format';
import { hasErrors } from '../../../lib/validation';

type Form = {
  title: string;
  kind: SessionKind;
  trainer_id: string;
  hall_id: string;
  date: string;
  start: string;
  end: string;
  capacity: string;
  price: string;
};
type Errors = Partial<Record<keyof Form, string>>;

const hhmm = (iso: string) => {
  const d = parseDate(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export function SessionFormDialog({ open, session, onClose }: { open: boolean; session: Session | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const trainers = useQuery({ queryKey: ['trainers'], queryFn: trainersApi.list, enabled: open });
  const halls = useQuery({ queryKey: ['halls'], queryFn: hallsApi.list, enabled: open });
  const [form, setForm] = useState<Form>({ title: '', kind: 'group', trainer_id: '', hall_id: '', date: today(), start: '18:00', end: '19:00', capacity: '12', price: '0' });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setFormError(null);
    setForm(
      session
        ? {
            title: session.title,
            kind: session.kind,
            trainer_id: String(session.trainer_id),
            hall_id: String(session.hall_id),
            date: isoDate(parseDate(session.start_at)),
            start: hhmm(session.start_at),
            end: hhmm(session.end_at),
            capacity: String(session.capacity),
            price: String(session.price),
          }
        : { title: '', kind: 'group', trainer_id: '', hall_id: '', date: today(), start: '18:00', end: '19:00', capacity: '12', price: '0' },
    );
  }, [open, session]);

  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const trainer = trainers.data?.find((t) => String(t.id) === form.trainer_id);
  const hall = halls.data?.find((h) => String(h.id) === form.hall_id);
  const weekday = form.date ? (parseDate(form.date).getDay() + 6) % 7 : -1;
  const daySlots = trainer?.schedule.filter((s) => s.weekday === weekday) ?? [];

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const cap = Number(form.capacity);
    const price = Number(form.price.replace(',', '.'));
    const errs: Errors = {
      title: form.title.trim() ? undefined : 'Введіть назву заняття',
      trainer_id: form.trainer_id ? undefined : 'Оберіть тренера',
      hall_id: form.hall_id ? undefined : 'Оберіть зал',
      date: form.date ? undefined : 'Вкажіть дату',
      start: form.start ? undefined : 'Вкажіть час початку',
      end: !form.end ? 'Вкажіть час завершення' : form.end <= form.start ? 'Завершення має бути пізніше за початок' : undefined,
      capacity: !Number.isInteger(cap) || cap < 1 ? 'Вкажіть кількість місць — ціле число від 1' : hall && cap > hall.capacity ? `Зал вміщує не більше ${hall.capacity} осіб` : undefined,
      price: Number.isNaN(price) || price < 0 || form.price.trim() === '' ? 'Вкажіть ціну, 0 — безкоштовно за абонементом' : undefined,
    };
    setErrors(errs);
    setFormError(null);
    if (hasErrors(errs)) return focusFirstInvalid(formRef.current);
    setBusy(true);
    try {
      const body = {
        title: form.title.trim(),
        kind: form.kind,
        trainer_id: Number(form.trainer_id),
        hall_id: Number(form.hall_id),
        start_at: isoDateTime(form.date, form.start),
        end_at: isoDateTime(form.date, form.end),
        capacity: cap,
        price,
      };
      if (session) await sessionsApi.update(session.id, body);
      else await sessionsApi.create(body);
      qc.invalidateQueries({ queryKey: ['sessions'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success(session ? 'Заняття збережено' : `Заняття «${body.title}» заплановано`);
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
      wide
      title={session ? 'Редагувати заняття' : 'Нове заняття'}
      footer={
        <>
          <Button onClick={onClose}>Скасувати</Button>
          <Button variant="primary" type="submit" form="session-form" loading={busy}>
            {session ? 'Зберегти зміни' : 'Запланувати заняття'}
          </Button>
        </>
      }
    >
      <form id="session-form" ref={formRef} className="form" onSubmit={onSubmit} noValidate>
        <FormAlert message={formError} />
        <div className="form-grid">
          <Field label="Назва" error={errors.title} required className="span-all">
            <Input value={form.title} onChange={set('title')} placeholder="Функціональний тренінг" />
          </Field>
          <Field label="Формат">
            <Select
              value={form.kind}
              onChange={(e) => {
                const kind = e.target.value as SessionKind;
                setForm((f) => ({ ...f, kind, capacity: kind === 'individual' ? '1' : f.capacity === '1' ? '12' : f.capacity }));
              }}
            >
              <option value="group">Групове</option>
              <option value="individual">Індивідуальне</option>
            </Select>
          </Field>
          <Field label="Тренер" error={errors.trainer_id} required>
            <Select value={form.trainer_id} onChange={set('trainer_id')} disabled={trainers.isPending}>
              <option value="">{trainers.isPending ? 'Завантаження…' : 'Оберіть тренера'}</option>
              {trainers.data
                ?.filter((t) => t.is_active || String(t.id) === form.trainer_id)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="Зал" error={errors.hall_id} required>
            <Select value={form.hall_id} onChange={set('hall_id')} disabled={halls.isPending}>
              <option value="">{halls.isPending ? 'Завантаження…' : 'Оберіть зал'}</option>
              {halls.data
                ?.filter((h) => h.is_active || String(h.id) === form.hall_id)
                .map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} · до {h.capacity} осіб
                  </option>
                ))}
            </Select>
          </Field>
          <Field
            label="Дата"
            error={errors.date}
            required
            hint={
              trainer && weekday >= 0
                ? daySlots.length
                  ? `${WEEKDAYS[weekday]}: тренер працює ${daySlots.map((s) => `${s.start_time.slice(0, 5)}–${s.end_time.slice(0, 5)}`).join(', ')}`
                  : `${WEEKDAYS[weekday]}: у тренера вихідний`
                : undefined
            }
          >
            <Input type="date" value={form.date} onChange={set('date')} />
          </Field>
          <Field label="Початок" error={errors.start} required>
            <Input type="time" step={300} value={form.start} onChange={set('start')} />
          </Field>
          <Field label="Завершення" error={errors.end} required>
            <Input type="time" step={300} value={form.end} onChange={set('end')} />
          </Field>
          <Field label="Місць" error={errors.capacity} required>
            <Input type="number" inputMode="numeric" min={1} value={form.capacity} onChange={set('capacity')} />
          </Field>
          <Field label="Ціна, ₴" error={errors.price} hint="Для індивідуальних занять — сплачується при записі" required>
            <Input inputMode="decimal" value={form.price} onChange={set('price')} />
          </Field>
        </div>
      </form>
    </Dialog>
  );
}
