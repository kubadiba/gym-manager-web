import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { tariffsApi } from '../../api/endpoints';
import { ApiError, errorMessage } from '../../api/client';
import type { TariffKind, TariffPlan } from '../../api/types';
import { Button } from '../../components/ui/Button';
import { Badge, Card, EmptyState, PageHeader, QueryView, Table } from '../../components/ui/Display';
import { ConfirmDialog, Dialog } from '../../components/ui/Dialog';
import { Field, FormAlert, Input, Select, Textarea, focusFirstInvalid } from '../../components/ui/Field';
import { useToast } from '../../components/ui/Toast';
import { useApiMutation } from '../../lib/mutations';
import { usePageTitle } from '../../lib/hooks';
import { fmt, labels } from '../../lib/format';
import { hasErrors, orNull } from '../../lib/validation';

type Form = { name: string; kind: TariffKind; duration_days: string; visits_limit: string; price: string; description: string; is_active: boolean };
type Errors = Partial<Record<keyof Form, string>>;

/** Sensible defaults per kind (the backend factory builds the membership from the kind) */
const KIND_DEFAULTS: Record<TariffKind, { duration_days: string; visits_limit: string }> = {
  single: { duration_days: '1', visits_limit: '1' },
  visit_pack: { duration_days: '60', visits_limit: '10' },
  monthly: { duration_days: '30', visits_limit: '' },
  yearly: { duration_days: '365', visits_limit: '' },
  custom: { duration_days: '30', visits_limit: '' },
};

function TariffDialog({ open, tariff, onClose }: { open: boolean; tariff: TariffPlan | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState<Form>({ name: '', kind: 'monthly', duration_days: '30', visits_limit: '', price: '', description: '', is_active: true });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setFormError(null);
    setForm(
      tariff
        ? {
            name: tariff.name,
            kind: tariff.kind,
            duration_days: String(tariff.duration_days),
            visits_limit: tariff.visits_limit == null ? '' : String(tariff.visits_limit),
            price: String(tariff.price),
            description: tariff.description ?? '',
            is_active: tariff.is_active,
          }
        : { name: '', kind: 'monthly', duration_days: '30', visits_limit: '', price: '', description: '', is_active: true },
    );
  }, [open, tariff]);

  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const dur = Number(form.duration_days);
    const lim = form.visits_limit.trim() === '' ? null : Number(form.visits_limit);
    const price = Number(form.price.replace(',', '.'));
    const errs: Errors = {
      name: form.name.trim() ? undefined : 'Введіть назву тарифу',
      duration_days: Number.isInteger(dur) && dur > 0 ? undefined : 'Вкажіть тривалість у днях — ціле число більше нуля',
      visits_limit: lim === null || (Number.isInteger(lim) && lim > 0) ? undefined : 'Вкажіть ціле число більше нуля або залиште порожнім',
      price: form.price.trim() !== '' && price >= 0 && !Number.isNaN(price) ? undefined : 'Вкажіть ціну, наприклад 850',
    };
    if (!errs.visits_limit && (form.kind === 'single' || form.kind === 'visit_pack') && lim === null)
      errs.visits_limit = 'Для цього виду тарифу вкажіть кількість відвідувань';
    setErrors(errs);
    setFormError(null);
    if (hasErrors(errs)) return focusFirstInvalid(formRef.current);
    setBusy(true);
    try {
      const body = { name: form.name.trim(), kind: form.kind, duration_days: dur, visits_limit: lim, price, description: orNull(form.description), is_active: form.is_active };
      if (tariff) await tariffsApi.update(tariff.id, body);
      else await tariffsApi.create(body);
      qc.invalidateQueries({ queryKey: ['tariffs'] });
      toast.success(tariff ? 'Тариф збережено' : `Тариф «${body.name}» створено`);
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
      title={tariff ? 'Редагувати тариф' : 'Новий тарифний план'}
      footer={
        <>
          <Button onClick={onClose}>Скасувати</Button>
          <Button variant="primary" type="submit" form="tariff-form" loading={busy}>
            {tariff ? 'Зберегти зміни' : 'Створити тариф'}
          </Button>
        </>
      }
    >
      <form id="tariff-form" ref={formRef} className="form" onSubmit={onSubmit} noValidate>
        <FormAlert message={formError} />
        <Field label="Назва" error={errors.name} required>
          <Input value={form.name} onChange={set('name')} placeholder="Безлім на місяць" />
        </Field>
        <Field label="Вид тарифу" hint="Від виду залежить, як рахуються термін і відвідування">
          <Select
            value={form.kind}
            onChange={(e) => {
              const kind = e.target.value as TariffKind;
              setForm((f) => ({ ...f, kind, ...(tariff ? {} : KIND_DEFAULTS[kind]) }));
            }}
          >
            {(Object.keys(labels.tariffKind) as TariffKind[]).map((k) => (
              <option key={k} value={k}>
                {labels.tariffKind[k]}
              </option>
            ))}
          </Select>
        </Field>
        <div className="form-grid">
          <Field label="Тривалість, днів" error={errors.duration_days} required>
            <Input type="number" inputMode="numeric" min={1} value={form.duration_days} onChange={set('duration_days')} />
          </Field>
          <Field label="Ліміт відвідувань" error={errors.visits_limit} hint="Порожньо — без обмежень">
            <Input type="number" inputMode="numeric" min={1} value={form.visits_limit} onChange={set('visits_limit')} />
          </Field>
          <Field label="Ціна, ₴" error={errors.price} required>
            <Input inputMode="decimal" value={form.price} onChange={set('price')} placeholder="850" />
          </Field>
        </div>
        <Field label="Опис" error={errors.description}>
          <Textarea rows={2} value={form.description} onChange={set('description')} />
        </Field>
        <label className="checkbox">
          <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
          Доступний для продажу
        </label>
      </form>
    </Dialog>
  );
}

export function TariffsPage() {
  usePageTitle('Тарифні плани');
  const q = useQuery({ queryKey: ['tariffs', 'all'], queryFn: () => tariffsApi.list(false) });
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TariffPlan | null>(null);
  const [toArchive, setToArchive] = useState<TariffPlan | null>(null);
  const archive = useApiMutation((t: TariffPlan) => tariffsApi.remove(t.id), {
    invalidate: [['tariffs']],
    success: (_d, t) => `Тариф «${t.name}» знято з продажу`,
    silentError: true,
  });
  const openNew = () => {
    setEditing(null);
    setOpen(true);
  };

  return (
    <>
      <PageHeader
        title="Тарифні плани"
        description="Разові відвідування, пакети, місячні й річні абонементи. Неактивні тарифи не продаються, але чинні абонементи діють."
        actions={
          <Button variant="primary" icon="plus" onClick={openNew}>
            Створити тариф
          </Button>
        }
      />
      <Card flush as="div">
        <QueryView
          query={q}
          empty={
            <EmptyState
              icon="tag"
              title="Тарифів ще немає"
              text="Створіть перший тариф, щоб продавати абонементи."
              action={
                <Button variant="primary" icon="plus" onClick={openNew}>
                  Створити тариф
                </Button>
              }
            />
          }
        >
          {(rows) => (
            <Table caption="Тарифні плани">
              <thead>
                <tr>
                  <th scope="col">Назва</th>
                  <th scope="col">Вид</th>
                  <th scope="col" className="num">
                    Днів
                  </th>
                  <th scope="col" className="num">
                    Відвідувань
                  </th>
                  <th scope="col" className="num">
                    Ціна
                  </th>
                  <th scope="col">Стан</th>
                  <th scope="col">
                    <span className="visually-hidden">Дії</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <span className="cell-main">{t.name}</span>
                      {t.description && <span className="cell-sub">{t.description}</span>}
                    </td>
                    <td className="nowrap">{labels.tariffKind[t.kind] ?? t.kind}</td>
                    <td className="num">{t.duration_days}</td>
                    <td className="num">{t.visits_limit ?? '∞'}</td>
                    <td className="num nowrap">{fmt.money(t.price)}</td>
                    <td>{t.is_active ? <Badge tone="success">У продажу</Badge> : <Badge>Знято з продажу</Badge>}</td>
                    <td className="actions">
                      <span className="actions-inner">
                        <Button
                          variant="ghost"
                          size="sm"
                          icon="edit"
                          title="Редагувати"
                          aria-label={`Редагувати тариф ${t.name}`}
                          onClick={() => {
                            setEditing(t);
                            setOpen(true);
                          }}
                        />
                        {t.is_active && (
                          <Button variant="danger-ghost" size="sm" icon="ban" title="Зняти з продажу" aria-label={`Зняти з продажу тариф ${t.name}`} onClick={() => setToArchive(t)} />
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
      <TariffDialog open={open} tariff={editing} onClose={() => setOpen(false)} />
      <ConfirmDialog
        open={!!toArchive}
        title={`Зняти з продажу тариф «${toArchive?.name ?? ''}»?`}
        message="Тариф більше не можна буде купити. Уже продані абонементи діятимуть до кінця терміну."
        confirmLabel="Зняти з продажу"
        onConfirm={() => archive.mutateAsync(toArchive!)}
        onClose={() => setToArchive(null)}
      />
    </>
  );
}
