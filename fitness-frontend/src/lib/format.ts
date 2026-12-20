import type {
  ActivityLevel,
  BookingStatus,
  MembershipStatus,
  NotificationChannel,
  NotificationKind,
  PaymentMethod,
  SessionKind,
  SessionStatus,
  TariffKind,
} from '../api/types';

const LOCALE = 'uk-UA';

const money = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const num = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });
const dateFmt = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });
const dateShort = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' });
const dateTimeFmt = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const timeFmt = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit' });
const weekdayFmt = new Intl.DateTimeFormat(LOCALE, { weekday: 'short' });
const weekdayLong = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
const monthShortFmt = new Intl.DateTimeFormat(LOCALE, { month: 'short' });
const monthFmt = new Intl.DateTimeFormat(LOCALE, { month: 'long' });

/** Parse "YYYY-MM-DD" or naive ISO datetime as local time */
export function parseDate(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  return new Date(value.replace(/Z$/, ''));
}

export const fmt = {
  money: (v: number | null | undefined) => (v == null ? '—' : `${money.format(v)} ₴`),
  number: (v: number | null | undefined) => (v == null ? '—' : num.format(v)),
  date: (v: string | null | undefined) => (v ? dateFmt.format(parseDate(v)) : '—'),
  dateShort: (v: string | null | undefined) => (v ? dateShort.format(parseDate(v)) : '—'),
  dateTime: (v: string | null | undefined) => (v ? dateTimeFmt.format(parseDate(v)) : '—'),
  time: (v: string | null | undefined) => (v ? timeFmt.format(parseDate(v)) : '—'),
  weekday: (d: Date) => weekdayFmt.format(d),
  dayLong: (d: Date) => weekdayLong.format(d),
  month: (m: number) => monthFmt.format(new Date(2026, m - 1, 1)),
  monthShort: (d: Date) => monthShortFmt.format(d).replace('.', ''),
  timeRange: (a: string, b: string) => `${fmt.time(a)}–${fmt.time(b)}`,
};

/** Local date → "YYYY-MM-DD" */
export function isoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Local date+time → "YYYY-MM-DDTHH:MM:00" */
export function isoDateTime(date: string, time: string): string {
  return `${date}T${time}:00`;
}

export function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

export function startOfWeek(d: Date): Date {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const wd = (r.getDay() + 6) % 7; // Mon = 0
  return addDays(r, -wd);
}

export const today = () => isoDate(new Date());

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

/** Ukrainian plural: plural(5, ['день', 'дні', 'днів']) */
export function plural(n: number, forms: [string, string, string]): string {
  const rule = new Intl.PluralRules(LOCALE).select(n);
  const form = rule === 'one' ? forms[0] : rule === 'few' ? forms[1] : forms[2];
  return `${num.format(n)} ${form}`;
}

/** Only the word form: pluralWord(5, ['день', 'дні', 'днів']) → 'днів' */
export function pluralWord(n: number, forms: [string, string, string]): string {
  const rule = new Intl.PluralRules(LOCALE).select(n);
  return rule === 'one' ? forms[0] : rule === 'few' ? forms[1] : forms[2];
}

export const WEEKDAYS = ['Понеділок', 'Вівторок', 'Середа', 'Четвер', 'Пʼятниця', 'Субота', 'Неділя'];
export const WEEKDAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];

export const labels = {
  tariffKind: {
    single: 'Разове відвідування',
    visit_pack: 'Пакет відвідувань',
    monthly: 'Місячний',
    yearly: 'Річний',
    custom: 'Індивідуальний',
  } satisfies Record<TariffKind, string>,
  membershipStatus: {
    active: 'Активний',
    expired: 'Завершився',
    frozen: 'Заморожений',
    cancelled: 'Скасований',
  } satisfies Record<MembershipStatus, string>,
  sessionKind: { group: 'Групове', individual: 'Індивідуальне' } satisfies Record<SessionKind, string>,
  sessionStatus: { scheduled: 'Заплановано', cancelled: 'Скасовано', completed: 'Відбулося' } satisfies Record<
    SessionStatus,
    string
  >,
  bookingStatus: { booked: 'Записаний', cancelled: 'Скасовано', attended: 'Був присутній', missed: 'Пропустив' } satisfies Record<
    BookingStatus,
    string
  >,
  paymentMethod: { cash: 'Готівка', card: 'Картка', online: 'Онлайн' } satisfies Record<PaymentMethod, string>,
  notificationKind: {
    membership_expiring: 'Абонемент закінчується',
    membership_expired: 'Абонемент завершився',
    booking: 'Запис на заняття',
    info: 'Інформація',
  } satisfies Record<NotificationKind, string>,
  channel: { in_app: 'У застосунку', email: 'Email', sms: 'SMS' } satisfies Record<NotificationChannel, string>,
  activity: { high: 'Висока', medium: 'Середня', low: 'Низька', none: 'Немає' } satisfies Record<ActivityLevel, string>,
};

export type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

export const tones = {
  membership: { active: 'success', expired: 'neutral', frozen: 'accent', cancelled: 'danger' } as Record<string, Tone>,
  session: { scheduled: 'accent', cancelled: 'danger', completed: 'neutral' } as Record<string, Tone>,
  booking: { booked: 'accent', cancelled: 'neutral', attended: 'success', missed: 'warning' } as Record<string, Tone>,
  activity: { high: 'success', medium: 'accent', low: 'warning', none: 'neutral' } as Record<string, Tone>,
};

export function label<T extends Record<string, string>>(map: T, key: string | null | undefined): string {
  if (!key) return '—';
  return (map as Record<string, string>)[key] ?? key;
}
