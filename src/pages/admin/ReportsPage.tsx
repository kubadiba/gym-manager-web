import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { reportsApi } from '../../api/endpoints';
import type { ActivityLevel } from '../../api/types';
import { Card, EmptyState, PageHeader, QueryView, Table } from '../../components/ui/Display';
import { Field, Input, Select } from '../../components/ui/Field';
import { Segmented, Tabs } from '../../components/ui/Tabs';
import { ActivityBadge, MembershipBadge } from '../../components/StatusBadges';
import { BarChart, HBarList, WeekdayHeatmap } from '../../components/Charts';
import { usePageTitle } from '../../lib/hooks';
import { addDays, fmt, isoDate, label, labels, plural } from '../../lib/format';

function PeriodFilter({ from, to, setFrom, setTo }: { from: string; to: string; setFrom: (v: string) => void; setTo: (v: string) => void }) {
  return (
    <div className="toolbar" role="group" aria-label="Період звіту">
      <Field label="З" error={from > to ? 'Початок пізніше за кінець' : undefined}>
        <Input type="date" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} />
      </Field>
      <Field label="По">
        <Input type="date" value={to} onChange={(e) => e.target.value && setTo(e.target.value)} />
      </Field>
    </div>
  );
}

function usePeriod(daysBack: number, daysForward = 0) {
  const [from, setFrom] = useState(isoDate(addDays(new Date(), -daysBack)));
  const [to, setTo] = useState(isoDate(addDays(new Date(), daysForward)));
  return { from, to, setFrom, setTo, valid: from <= to };
}

function ActivityReport() {
  const p = usePeriod(30);
  const [level, setLevel] = useState<ActivityLevel | ''>('');
  const q = useQuery({
    queryKey: ['reports', 'activity', p.from, p.to],
    queryFn: () => reportsApi.clientActivity({ date_from: p.from, date_to: p.to }),
    enabled: p.valid,
    placeholderData: (x) => x,
  });
  const counts = useMemo(() => {
    const c: Record<string, number> = { high: 0, medium: 0, low: 0, none: 0 };
    q.data?.forEach((r) => (c[r.activity] = (c[r.activity] ?? 0) + 1));
    return c;
  }, [q.data]);

  return (
    <div className="stack">
      <PeriodFilter {...p} />
      <p className="caption" style={{ marginTop: 'calc(-1 * var(--space-4))' }}>
        Рівень активності визначається за кількістю відвідувань у перерахунку на 30 днів обраного періоду.
      </p>
      {q.data && (
        <div className="kpi-grid" aria-label="Розподіл за активністю" role="group">
          {(['high', 'medium', 'low', 'none'] as ActivityLevel[]).map((l) => (
            <div key={l} className="card kpi">
              <span className="kpi__label">
                <ActivityBadge level={l} />
              </span>
              <span className="kpi__value">{counts[l]}</span>
            </div>
          ))}
        </div>
      )}
      <div className="toolbar" style={{ marginBottom: 0 }}>
        <Field label="Активність">
          <Select value={level} onChange={(e) => setLevel(e.target.value as ActivityLevel | '')}>
            <option value="">Усі рівні</option>
            {(['high', 'medium', 'low', 'none'] as ActivityLevel[]).map((l) => (
              <option key={l} value={l}>
                {labels.activity[l]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Card flush as="div">
        <QueryView
          query={q}
          isEmpty={(rows) => !rows.some((r) => !level || r.activity === level)}
          empty={<EmptyState icon="users" title="Немає клієнтів для звіту" text="Змініть період або фільтр активності." />}
        >
          {(rows) => (
            <Table caption="Загальний список клієнтів з активністю відвідувань">
              <thead>
                <tr>
                  <th scope="col">Клієнт</th>
                  <th scope="col">Абонемент</th>
                  <th scope="col" className="num">
                    Відвідувань
                  </th>
                  <th scope="col" className="num">
                    Записів
                  </th>
                  <th scope="col">Останній візит</th>
                  <th scope="col">Активність</th>
                </tr>
              </thead>
              <tbody>
                {rows
                  .filter((r) => !level || r.activity === level)
                  .sort((a, b) => b.visits_count - a.visits_count)
                  .map((r) => (
                    <tr key={r.client_id}>
                      <td>
                        <Link to={`/admin/clients/${r.client_id}`} className="cell-main">
                          {r.client_name}
                        </Link>
                        <span className="cell-sub num">{r.phone}</span>
                      </td>
                      <td>
                        {r.membership_status && r.membership_status !== 'none' ? <MembershipBadge status={r.membership_status} /> : <span className="muted">Немає</span>}
                        {r.tariff_name && (
                          <span className="cell-sub">
                            {r.tariff_name}
                            {r.end_date && ` · до ${fmt.date(r.end_date)}`}
                          </span>
                        )}
                      </td>
                      <td className="num">{r.visits_count}</td>
                      <td className="num">{r.bookings_count}</td>
                      <td className="nowrap">{fmt.dateTime(r.last_visit_at)}</td>
                      <td>
                        <ActivityBadge level={r.activity} />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </Table>
          )}
        </QueryView>
      </Card>
    </div>
  );
}

function IncomeReport() {
  const now = new Date();
  const [period, setPeriod] = useState<'month' | 'year'>('month');
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const q = useQuery({
    queryKey: ['reports', 'income', period, year, month],
    queryFn: () => reportsApi.income({ period, year, month: period === 'month' ? month : undefined }),
    placeholderData: (x) => x,
  });
  const years = [now.getFullYear() - 2, now.getFullYear() - 1, now.getFullYear()];
  const periodLabel = period === 'month' ? `${fmt.month(month)} ${year}` : `${year} рік`;

  return (
    <div className="stack">
      <div className="toolbar" style={{ alignItems: 'flex-end' }}>
        <Field label="Період">
          <span>
            <Segmented
              label="Період звіту"
              value={period}
              onChange={setPeriod}
              options={[
                { value: 'month', label: 'Місяць' },
                { value: 'year', label: 'Рік' },
              ]}
            />
          </span>
        </Field>
        {period === 'month' && (
          <Field label="Місяць">
            <Select value={month} onChange={(e) => setMonth(Number(e.target.value))}>
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {fmt.month(i + 1)}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Рік">
          <Select value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <QueryView query={q} loadingLabel="Рахуємо доходи…">
        {(r) => (
          <>
            <div className="kpi-grid">
              <div className="card kpi">
                <span className="kpi__label">Дохід · {periodLabel}</span>
                <span className="kpi__value">{fmt.money(r.total)}</span>
              </div>
              <div className="card kpi">
                <span className="kpi__label">Продано абонементів</span>
                <span className="kpi__value">{r.by_tariff.reduce((s, t) => s + t.count, 0)}</span>
              </div>
              <div className="card kpi">
                <span className="kpi__label">{period === 'month' ? 'Середній дохід за день' : 'Середній дохід за місяць'}</span>
                <span className="kpi__value">{fmt.money(r.by_day_or_month.length ? Math.round(r.total / r.by_day_or_month.length) : 0)}</span>
              </div>
            </div>
            <Card title={period === 'month' ? 'Дохід за днями' : 'Дохід за місяцями'} subtitle={periodLabel}>
              {r.total > 0 ? (
                <BarChart data={r.by_day_or_month.map((d) => ({ label: d.label, value: d.amount }))} label={`Дохід ${periodLabel}`} />
              ) : (
                <EmptyState icon="chart" title="За цей період доходів немає" text="Оберіть інший місяць або рік." />
              )}
            </Card>
            <div className="grid-2">
              <Card title="За тарифами">
                {r.by_tariff.length ? (
                  <HBarList
                    label="Дохід за тарифами"
                    data={[...r.by_tariff].sort((a, b) => b.amount - a.amount).map((t) => ({ label: t.tariff_name, value: t.amount, sub: plural(t.count, ['продаж', 'продажі', 'продажів']) }))}
                    format={fmt.money}
                  />
                ) : (
                  <p className="muted">Продажів абонементів немає.</p>
                )}
              </Card>
              <Card title="За способом оплати">
                {r.by_method.length ? (
                  <HBarList
                    label="Дохід за способом оплати"
                    data={[...r.by_method].sort((a, b) => b.amount - a.amount).map((m) => ({ label: label(labels.paymentMethod, m.method), value: m.amount }))}
                    format={fmt.money}
                  />
                ) : (
                  <p className="muted">Оплат немає.</p>
                )}
              </Card>
            </div>
          </>
        )}
      </QueryView>
    </div>
  );
}

function TrainerLoadReport() {
  const p = usePeriod(28);
  const q = useQuery({
    queryKey: ['reports', 'trainer-load', p.from, p.to],
    queryFn: () => reportsApi.trainerLoad({ date_from: p.from, date_to: p.to }),
    enabled: p.valid,
    placeholderData: (x) => x,
  });
  return (
    <div className="stack">
      <PeriodFilter {...p} />
      <QueryView query={q} empty={<EmptyState icon="whistle" title="Занять за період не було" text="Змініть період звіту." />}>
        {(rows) => (
          <>
            <Card title="Години тренерів за днями тижня" subtitle="Чим темніша клітинка, тим більше годин занять">
              <WeekdayHeatmap caption="Завантаженість тренерів" rows={rows.map((r) => ({ label: r.trainer_name, values: r.by_weekday }))} />
            </Card>
            <Card flush as="div">
              <Table caption="Завантаженість тренерів, підсумки">
                <thead>
                  <tr>
                    <th scope="col">Тренер</th>
                    <th scope="col" className="num">
                      Занять
                    </th>
                    <th scope="col" className="num">
                      Годин
                    </th>
                    <th scope="col" className="num">
                      Записів клієнтів
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {[...rows]
                    .sort((a, b) => b.hours - a.hours)
                    .map((r) => (
                      <tr key={r.trainer_id}>
                        <td className="cell-main">
                          <Link to={`/admin/trainers/${r.trainer_id}`}>{r.trainer_name}</Link>
                        </td>
                        <td className="num">{r.sessions_count}</td>
                        <td className="num">{fmt.number(r.hours)}</td>
                        <td className="num">{r.booked_total}</td>
                      </tr>
                    ))}
                </tbody>
              </Table>
            </Card>
          </>
        )}
      </QueryView>
    </div>
  );
}

function HallLoadReport() {
  const p = usePeriod(28);
  const q = useQuery({
    queryKey: ['reports', 'hall-load', p.from, p.to],
    queryFn: () => reportsApi.hallLoad({ date_from: p.from, date_to: p.to }),
    enabled: p.valid,
    placeholderData: (x) => x,
  });
  return (
    <div className="stack">
      <PeriodFilter {...p} />
      <QueryView query={q} empty={<EmptyState icon="building" title="Занять за період не було" text="Змініть період звіту." />}>
        {(rows) => (
          <>
            <Card title="Години занять у залах за днями тижня">
              <WeekdayHeatmap caption="Завантаженість залів" rows={rows.map((r) => ({ label: r.hall_name, values: r.by_weekday }))} />
            </Card>
            <Card title="Заповненість місць" subtitle="Частка зайнятих місць на заняттях у залі">
              <HBarList
                label="Заповненість залів"
                data={[...rows].sort((a, b) => b.occupancy_percent - a.occupancy_percent).map((r) => ({ label: r.hall_name, value: r.occupancy_percent, sub: `${r.sessions_count} занять · ${fmt.number(r.hours)} год` }))}
                format={(v) => `${fmt.number(v)} %`}
              />
            </Card>
          </>
        )}
      </QueryView>
    </div>
  );
}

export function ReportsPage() {
  usePageTitle('Звіти');
  const [tab, setTab] = useState('activity');
  return (
    <>
      <PageHeader title="Звіти" description="Активність клієнтів, доходи клубу та завантаженість тренерів і залів." />
      <Tabs
        label="Звіти"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'activity', label: 'Активність клієнтів' },
          { id: 'income', label: 'Доходи' },
          { id: 'trainers', label: 'Тренери' },
          { id: 'halls', label: 'Зали' },
        ]}
      >
        {tab === 'activity' && <ActivityReport />}
        {tab === 'income' && <IncomeReport />}
        {tab === 'trainers' && <TrainerLoadReport />}
        {tab === 'halls' && <HallLoadReport />}
      </Tabs>
    </>
  );
}
