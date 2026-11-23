import { useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Membership } from '../../../api/types';
import { membershipsApi } from '../../../api/endpoints';
import { errorMessage } from '../../../api/client';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog, Dialog } from '../../../components/ui/Dialog';
import { Field, FormAlert, Input, focusFirstInvalid } from '../../../components/ui/Field';
import { useToast } from '../../../components/ui/Toast';

function useInvalidate() {
  const qc = useQueryClient();
  return () => ['memberships', 'clients', 'dashboard'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
}

/** Freeze / unfreeze / cancel buttons for one membership row. */
export function MembershipActions({ m }: { m: Membership }) {
  const toast = useToast();
  const invalidate = useInvalidate();
  const formRef = useRef<HTMLFormElement>(null);
  const [freezeOpen, setFreezeOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [days, setDays] = useState('14');
  const [err, setErr] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function freeze(e: FormEvent) {
    e.preventDefault();
    const n = Number(days);
    if (!Number.isInteger(n) || n < 1 || n > 90) {
      setErr('Вкажіть від 1 до 90 днів');
      return focusFirstInvalid(formRef.current);
    }
    setErr(undefined);
    setBusy(true);
    setFormError(null);
    try {
      await membershipsApi.freeze(m.id, n);
      invalidate();
      toast.success(`Абонемент заморожено на ${n} дн.`);
      setFreezeOpen(false);
    } catch (e2) {
      setFormError(errorMessage(e2));
    } finally {
      setBusy(false);
    }
  }

  async function unfreeze() {
    try {
      await membershipsApi.unfreeze(m.id);
      invalidate();
      toast.success('Абонемент розморожено');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  if (m.status === 'cancelled' || m.status === 'expired') return null;

  return (
    <span className="actions-inner">
      {m.status === 'active' && (
        <Button size="sm" variant="ghost" icon="snowflake" onClick={() => setFreezeOpen(true)} aria-label={`Заморозити абонемент ${m.tariff_name}, ${m.client_name}`}>
          Заморозити
        </Button>
      )}
      {m.status === 'frozen' && (
        <Button size="sm" variant="ghost" icon="play" onClick={unfreeze} aria-label={`Розморозити абонемент ${m.tariff_name}, ${m.client_name}`}>
          Розморозити
        </Button>
      )}
      <Button size="sm" variant="danger-ghost" icon="ban" onClick={() => setCancelOpen(true)} aria-label={`Скасувати абонемент ${m.tariff_name}, ${m.client_name}`}>
        Скасувати
      </Button>

      <Dialog
        open={freezeOpen}
        onClose={() => setFreezeOpen(false)}
        title="Заморозити абонемент"
        description={`${m.tariff_name} · ${m.client_name}. Термін дії продовжиться на кількість днів заморозки.`}
        footer={
          <>
            <Button onClick={() => setFreezeOpen(false)}>Скасувати</Button>
            <Button variant="primary" type="submit" form={`freeze-${m.id}`} loading={busy}>
              Заморозити абонемент
            </Button>
          </>
        }
      >
        <form id={`freeze-${m.id}`} ref={formRef} className="form" onSubmit={freeze} noValidate>
          <FormAlert message={formError} />
          <Field label="Кількість днів" error={err} hint="Від 1 до 90 днів" required>
            <Input type="number" inputMode="numeric" min={1} max={90} value={days} onChange={(e) => setDays(e.target.value)} />
          </Field>
        </form>
      </Dialog>

      <ConfirmDialog
        open={cancelOpen}
        title={`Скасувати абонемент «${m.tariff_name}»?`}
        message={`Абонемент клієнта ${m.client_name} перестане діяти одразу. Кошти автоматично не повертаються.`}
        confirmLabel="Скасувати абонемент"
        onConfirm={async () => {
          await membershipsApi.cancel(m.id);
          invalidate();
          toast.success('Абонемент скасовано');
        }}
        onClose={() => setCancelOpen(false)}
      />
    </span>
  );
}
