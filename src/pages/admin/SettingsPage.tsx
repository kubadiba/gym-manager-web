import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { settingsApi } from '../../api/endpoints';
import { errorMessage } from '../../api/client';
import type { Settings } from '../../api/types';
import { Button } from '../../components/ui/Button';
import { Card, PageHeader, QueryView } from '../../components/ui/Display';
import { Field, FormAlert, Input, focusFirstInvalid } from '../../components/ui/Field';
import { useToast } from '../../components/ui/Toast';
import { usePageTitle } from '../../lib/hooks';
import { labels } from '../../lib/format';
import { hasErrors } from '../../lib/validation';

const CHANNELS = ['in_app', 'email', 'sms'] as const;

function SettingsForm({ initial }: { initial: Settings }) {
  const qc = useQueryClient();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState({
    club_name: initial.club_name,
    notify_days_before: String(initial.notify_days_before),
    open_time: initial.open_time.slice(0, 5),
    close_time: initial.close_time.slice(0, 5),
    notification_channels: initial.notification_channels,
  });
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setForm({
      club_name: initial.club_name,
      notify_days_before: String(initial.notify_days_before),
      open_time: initial.open_time.slice(0, 5),
      close_time: initial.close_time.slice(0, 5),
      notification_channels: initial.notification_channels,
    });
  }, [initial]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const days = Number(form.notify_days_before);
    const errs = {
      club_name: form.club_name.trim() ? undefined : 'Введіть назву клубу',
      notify_days_before: Number.isInteger(days) && days >= 1 && days <= 30 ? undefined : 'Вкажіть від 1 до 30 днів',
      close_time: form.close_time > form.open_time ? undefined : 'Час закриття має бути пізніше за відкриття',
      channels: form.notification_channels.length ? undefined : 'Оберіть хоча б один канал',
    };
    setErrors(errs);
    setFormError(null);
    if (hasErrors(errs)) return focusFirstInvalid(formRef.current);
    setBusy(true);
    try {
      const saved = await settingsApi.update({ ...form, club_name: form.club_name.trim(), notify_days_before: days });
      qc.setQueryData(['settings'], saved);
      toast.success('Налаштування збережено');
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const toggle = (ch: string, on: boolean) =>
    setForm((f) => ({ ...f, notification_channels: on ? [...f.notification_channels, ch] : f.notification_channels.filter((c) => c !== ch) }));

  return (
    <form ref={formRef} className="form" onSubmit={onSubmit} noValidate style={{ maxWidth: '40rem' }}>
      <FormAlert message={formError} />
      <Card title="Клуб">
        <div className="form-grid">
          <Field label="Назва клубу" error={errors.club_name} required className="span-all">
            <Input value={form.club_name} onChange={(e) => setForm({ ...form, club_name: e.target.value })} />
          </Field>
          <Field label="Відкриття" required>
            <Input type="time" value={form.open_time} onChange={(e) => setForm({ ...form, open_time: e.target.value })} />
          </Field>
          <Field label="Закриття" error={errors.close_time} required>
            <Input type="time" value={form.close_time} onChange={(e) => setForm({ ...form, close_time: e.target.value })} />
          </Field>
        </div>
      </Card>
      <Card title="Сповіщення клієнтам">
        <div className="form">
          <Field label="Попереджати за, днів" error={errors.notify_days_before} hint="За скільки днів до закінчення абонемента надсилати нагадування" required>
            <Input type="number" inputMode="numeric" min={1} max={30} value={form.notify_days_before} onChange={(e) => setForm({ ...form, notify_days_before: e.target.value })} />
          </Field>
          <fieldset className="slot-fieldset" aria-describedby={errors.channels ? 'channels-error' : undefined}>
            <legend className="field__label">Канали сповіщень</legend>
            <div className="row" style={{ marginTop: 'var(--space-2)' }}>
              {CHANNELS.map((ch) => (
                <label key={ch} className="checkbox">
                  <input type="checkbox" checked={form.notification_channels.includes(ch)} onChange={(e) => toggle(ch, e.target.checked)} aria-invalid={errors.channels ? true : undefined} />
                  {labels.channel[ch]}
                </label>
              ))}
            </div>
            {errors.channels && (
              <span id="channels-error" className="field__error">
                {errors.channels}
              </span>
            )}
          </fieldset>
        </div>
      </Card>
      <div className="form-actions" style={{ justifyContent: 'flex-start' }}>
        <Button type="submit" variant="primary" loading={busy}>
          Зберегти налаштування
        </Button>
      </div>
    </form>
  );
}

export function SettingsPage() {
  usePageTitle('Налаштування');
  const q = useQuery({ queryKey: ['settings'], queryFn: settingsApi.get });
  return (
    <>
      <PageHeader title="Налаштування" description="Загальні параметри клубу та автоматичних сповіщень." />
      <QueryView query={q}>{(s) => <SettingsForm initial={s} />}</QueryView>
    </>
  );
}
