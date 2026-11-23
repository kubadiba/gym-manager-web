import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Dialog } from '../../../components/ui/Dialog';
import { Button } from '../../../components/ui/Button';
import { Field, FormAlert, Input, Select, focusFirstInvalid } from '../../../components/ui/Field';
import { useToast } from '../../../components/ui/Toast';
import { clientsApi, membershipsApi, tariffsApi } from '../../../api/endpoints';
import { errorMessage } from '../../../api/client';
import type { PaymentMethod } from '../../../api/types';
import { fmt, labels, today } from '../../../lib/format';
import { tariffFacts } from '../../../components/TariffCard';

export function SellMembershipDialog({
  open,
  onClose,
  clientId,
  clientName,
}: {
  open: boolean;
  onClose: () => void;
  clientId?: number;
  clientName?: string;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const tariffs = useQuery({ queryKey: ['tariffs', 'active'], queryFn: () => tariffsApi.list(true), enabled: open });
  const clients = useQuery({ queryKey: ['clients', 'all'], queryFn: () => clientsApi.list(), enabled: open && !clientId });

  const [client, setClient] = useState('');
  const [tariff, setTariff] = useState('');
  const [start, setStart] = useState(today());
  const [method, setMethod] = useState<PaymentMethod>('card');
  const [errors, setErrors] = useState<{ client?: string; tariff?: string; start?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setClient(clientId ? String(clientId) : '');
    setTariff('');
    setStart(today());
    setMethod('card');
    setErrors({});
    setFormError(null);
  }, [open, clientId]);

  const selected = tariffs.data?.find((t) => String(t.id) === tariff);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (!client) next.client = 'Оберіть клієнта';
    if (!tariff) next.tariff = 'Оберіть тарифний план';
    if (!start) next.start = 'Вкажіть дату початку';
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) return focusFirstInvalid(formRef.current);
    setBusy(true);
    try {
      const m = await membershipsApi.create({ client_id: Number(client), tariff_plan_id: Number(tariff), start_date: start, method });
      ['memberships', 'clients', 'dashboard', 'payments'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      toast.success(`Абонемент «${m.tariff_name}» оформлено для ${m.client_name}`);
      onClose();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Продати абонемент"
      description={clientName ? `Клієнт: ${clientName}` : undefined}
      footer={
        <>
          <Button onClick={onClose}>Скасувати</Button>
          <Button variant="primary" type="submit" form="sell-form" loading={busy}>
            {selected ? `Оформити за ${fmt.money(selected.price)}` : 'Оформити абонемент'}
          </Button>
        </>
      }
    >
      <form id="sell-form" ref={formRef} className="form" onSubmit={onSubmit} noValidate>
        <FormAlert message={formError || (tariffs.isError ? errorMessage(tariffs.error) : null)} />
        {!clientId && (
          <Field label="Клієнт" error={errors.client} required>
            <Select name="client" value={client} onChange={(e) => setClient(e.target.value)} disabled={clients.isPending}>
              <option value="">{clients.isPending ? 'Завантаження…' : 'Оберіть клієнта'}</option>
              {clients.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name} · {c.phone}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field
          label="Тарифний план"
          error={errors.tariff}
          required
          hint={selected ? `${labels.tariffKind[selected.kind]} · ${tariffFacts(selected).join(' · ')}` : undefined}
        >
          <Select name="tariff" value={tariff} onChange={(e) => setTariff(e.target.value)} disabled={tariffs.isPending}>
            <option value="">{tariffs.isPending ? 'Завантаження…' : 'Оберіть тариф'}</option>
            {tariffs.data?.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} — {fmt.money(t.price)}
              </option>
            ))}
          </Select>
        </Field>
        <div className="form-grid">
          <Field label="Дата початку" error={errors.start} required>
            <Input type="date" name="start_date" value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="Спосіб оплати">
            <Select name="method" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              <option value="card">{labels.paymentMethod.card}</option>
              <option value="cash">{labels.paymentMethod.cash}</option>
              <option value="online">{labels.paymentMethod.online}</option>
            </Select>
          </Field>
        </div>
      </form>
    </Dialog>
  );
}
