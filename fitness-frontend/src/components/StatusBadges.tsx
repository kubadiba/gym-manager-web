import { Badge } from './ui/Display';
import { label, labels, tones } from '../lib/format';
import type { Membership } from '../api/types';

export const MembershipBadge = ({ status }: { status: string }) => (
  <Badge tone={tones.membership[status] ?? 'neutral'}>{label(labels.membershipStatus, status)}</Badge>
);
export const SessionStatusBadge = ({ status }: { status: string }) => (
  <Badge tone={tones.session[status] ?? 'neutral'}>{label(labels.sessionStatus, status)}</Badge>
);
export const BookingBadge = ({ status }: { status: string }) => (
  <Badge tone={tones.booking[status] ?? 'neutral'}>{label(labels.bookingStatus, status)}</Badge>
);
export const ActivityBadge = ({ level }: { level: string }) => (
  <Badge tone={tones.activity[level] ?? 'neutral'}>{label(labels.activity, level)}</Badge>
);

/** Short summary of a client's current membership for table cells */
export function MembershipSummary({ m }: { m: Membership | null }) {
  if (!m) return <Badge>Без абонемента</Badge>;
  return (
    <span>
      <MembershipBadge status={m.status} />
      <span className="cell-sub">
        {m.tariff_name}
        {m.status === 'active' && <> · ще {m.days_left}&nbsp;дн.</>}
      </span>
    </span>
  );
}
