import { useEffect, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Dialog } from '../../../components/ui/Dialog';
import { Button } from '../../../components/ui/Button';
import { Field, FormAlert, Input, Select } from '../../../components/ui/Field';
import { useToast } from '../../../components/ui/Toast';
import { trainersApi } from '../../../api/endpoints';
import { errorMessage } from '../../../api/client';
import type { Trainer, WorkSlot } from '../../../api/types';
import { WEEKDAYS } from '../../../lib/format';

type Row = { key: number; weekday: string; start_time: string; end_time: string };
let seq = 1;

export function ScheduleEditorDialog({ open, trainer, onClose }: { open: boolean; trainer: Trainer; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [rows, setRows] = useState<Row[]>([]);
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setRowErrors({});
    setFormError(null);
    setRows(
      [...trainer.schedule]
        .sort((a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time))
        .map((s) => ({ key: seq++, weekday: String(s.weekday), start_time: s.start_time.slice(0, 5), end_time: s.end_time.slice(0, 5) })),
    );
  }, [open, trainer]);

  const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  function addRow() {
    const key = seq++;
    setRows((rs) => [...rs, { key, weekday: '0', start_time: '09:00', end_time: '17:00' }]);
    requestAnimationFrame(() => document.getElementById(`slot-day-${key}`)?.focus());
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const errs: Record<number, string> = {};
    for (const r of rows) {
      if (!r.start_time || !r.end_time) errs[r.key] = 'Вкажіть час початку і завершення';
      else if (r.start_time >= r.end_time) errs[r.key] = 'Час завершення має бути пізніше за початок';
      else {
        const overlap = rows.some(
          (o) => o.key !== r.key && o.weekday === r.weekday && o.start_time < r.end_time && r.start_time < o.end_time,
        );
        if (overlap) errs[r.key] = 'Проміжок перетинається з іншим у цей день';
      }
    }
    setRowErrors(errs);
    setFormError(null);
    if (Object.keys(errs).length) {
      const first = rows.find((r) => errs[r.key]);
      if (first) document.getElementById(`slot-start-${first.key}`)?.focus();
      return;
    }
    setBusy(true);
    try {
      const slots: Omit<WorkSlot, 'id'>[] = rows.map((r) => ({ weekday: Number(r.weekday), start_time: r.start_time, end_time: r.end_time }));
      await trainersApi.setSchedule(trainer.id, slots);
      qc.invalidateQueries({ queryKey: ['trainers'] });
      toast.success('Графік роботи збережено');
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
      wide
      title="Графік роботи"
      description={`${trainer.full_name}. Заняття можна планувати лише в межах цих годин.`}
      footer={
        <>
          <Button onClick={onClose}>Скасувати</Button>
          <Button variant="primary" type="submit" form="schedule-form" loading={busy}>
            Зберегти графік
          </Button>
        </>
      }
    >
      <form id="schedule-form" className="form" onSubmit={onSubmit} noValidate>
        <FormAlert message={formError} />
        {rows.length === 0 && <p className="muted">Робочих годин ще немає. Додайте перший проміжок.</p>}
        {rows.map((r, i) => (
          <fieldset key={r.key} className="slot-fieldset">
            <legend className="visually-hidden">Проміжок {i + 1}</legend>
            <div className="slot-row">
              <Field label="День тижня">
                <Select id={`slot-day-${r.key}`} value={r.weekday} onChange={(e) => update(r.key, { weekday: e.target.value })}>
                  {WEEKDAYS.map((d, idx) => (
                    <option key={d} value={idx}>
                      {d}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Початок" error={rowErrors[r.key]}>
                <Input id={`slot-start-${r.key}`} type="time" step={900} value={r.start_time} onChange={(e) => update(r.key, { start_time: e.target.value })} />
              </Field>
              <Field label="Кінець">
                <Input type="time" step={900} value={r.end_time} onChange={(e) => update(r.key, { end_time: e.target.value })} aria-invalid={rowErrors[r.key] ? true : undefined} />
              </Field>
              <Button
                variant="danger-ghost"
                icon="trash"
                aria-label={`Видалити проміжок ${i + 1}: ${WEEKDAYS[Number(r.weekday)]} ${r.start_time}–${r.end_time}`}
                title="Видалити проміжок"
                onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
              />
            </div>
          </fieldset>
        ))}
        <div>
          <Button icon="plus" onClick={addRow}>
            Додати проміжок
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
