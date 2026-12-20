import type { ReactNode } from 'react';
import type { Booking, Membership, Visit } from '../api/types';
import { fmt, labels } from '../lib/format';
import { BookingBadge, MembershipBadge } from './StatusBadges';
import { Table } from './ui/Display';

export function MembershipsTable({
  rows,
  caption,
  showClient,
  actions,
}: {
  rows: Membership[];
  caption: string;
  showClient?: (m: Membership) => ReactNode;
  actions?: (m: Membership) => ReactNode;
}) {
  return (
    <Table caption={caption}>
      <thead>
        <tr>
          {showClient && <th scope="col">Клієнт</th>}
          <th scope="col">Тариф</th>
          <th scope="col">Статус</th>
          <th scope="col">Діє</th>
          <th scope="col" className="num">
            Залишилось
          </th>
          <th scope="col" className="num">
            Сплачено
          </th>
          {actions && (
            <th scope="col">
              <span className="visually-hidden">Дії</span>
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map((m) => (
          <tr key={m.id}>
            {showClient && <td>{showClient(m)}</td>}
            <td>
              <span className="cell-main">{m.tariff_name}</span>
              <span className="cell-sub">{labels.tariffKind[m.kind] ?? m.kind}</span>
            </td>
            <td>
              <MembershipBadge status={m.status} />
            </td>
            <td className="nowrap num">
              {fmt.date(m.start_date)} – {fmt.date(m.end_date)}
            </td>
            <td className="num nowrap">
              {m.status === 'active' || m.status === 'frozen' ? (
                <>
                  {m.days_left}&nbsp;дн.
                  {m.visits_left != null && <span className="cell-sub">{m.visits_left}&nbsp;відв.</span>}
                </>
              ) : (
                '—'
              )}
            </td>
            <td className="num nowrap">{fmt.money(m.price_paid)}</td>
            {actions && <td className="actions">{actions(m)}</td>}
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

function duration(v: Visit): string {
  if (!v.check_out_at) return 'у клубі';
  const ms = new Date(v.check_out_at).getTime() - new Date(v.check_in_at).getTime();
  const min = Math.max(0, Math.round(ms / 60000));
  return min >= 60 ? `${Math.floor(min / 60)} год ${min % 60} хв` : `${min} хв`;
}

export function VisitsTable({
  rows,
  caption,
  showClient,
  actions,
}: {
  rows: Visit[];
  caption: string;
  showClient?: boolean;
  actions?: (v: Visit) => ReactNode;
}) {
  return (
    <Table caption={caption}>
      <thead>
        <tr>
          {showClient && <th scope="col">Клієнт</th>}
          <th scope="col">Дата</th>
          <th scope="col">Прихід</th>
          <th scope="col">Вихід</th>
          <th scope="col">Тривалість</th>
          {actions && (
            <th scope="col">
              <span className="visually-hidden">Дії</span>
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map((v) => (
          <tr key={v.id}>
            {showClient && <td className="cell-main">{v.client_name}</td>}
            <td className="nowrap">{fmt.date(v.check_in_at)}</td>
            <td className="num">{fmt.time(v.check_in_at)}</td>
            <td className="num">{v.check_out_at ? fmt.time(v.check_out_at) : '—'}</td>
            <td className="nowrap">{duration(v)}</td>
            {actions && <td className="actions">{actions(v)}</td>}
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

export function BookingsTable({
  rows,
  caption,
  showClient,
  actions,
}: {
  rows: Booking[];
  caption: string;
  showClient?: boolean;
  actions?: (b: Booking) => ReactNode;
}) {
  return (
    <Table caption={caption}>
      <thead>
        <tr>
          {showClient && <th scope="col">Клієнт</th>}
          <th scope="col">Заняття</th>
          <th scope="col">Коли</th>
          <th scope="col">Тренер · зал</th>
          <th scope="col">Статус</th>
          {actions && (
            <th scope="col">
              <span className="visually-hidden">Дії</span>
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map((b) => (
          <tr key={b.id}>
            {showClient && <td className="cell-main">{b.client_name}</td>}
            <td className="cell-main">{b.session_title}</td>
            <td className="nowrap num">{fmt.dateTime(b.session_start_at)}</td>
            <td>
              {b.trainer_name}
              <span className="cell-sub">{b.hall_name}</span>
            </td>
            <td>
              <BookingBadge status={b.status} />
            </td>
            {actions && <td className="actions">{actions(b)}</td>}
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

/** Sort newest first by a date field */
export function byDateDesc<T>(get: (x: T) => string) {
  return (a: T, b: T) => get(b).localeCompare(get(a));
}
