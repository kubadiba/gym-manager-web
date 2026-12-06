// Response shapes from API_CONTRACT.md

export type Role = 'admin' | 'trainer' | 'client';

export interface User {
  id: number;
  email: string;
  role: Role;
  full_name: string;
  client_id: number | null;
  trainer_id: number | null;
}

export interface AuthResponse {
  access_token: string;
  token_type: 'bearer';
  user: User;
}

export type MembershipStatus = 'active' | 'expired' | 'frozen' | 'cancelled';
export type TariffKind = 'single' | 'visit_pack' | 'monthly' | 'yearly' | 'custom';

export interface Membership {
  id: number;
  client_id: number;
  client_name: string;
  tariff_plan_id: number;
  tariff_name: string;
  kind: TariffKind;
  start_date: string;
  end_date: string;
  visits_left: number | null;
  price_paid: number;
  status: MembershipStatus;
  days_left: number;
}

export interface Client {
  id: number;
  full_name: string;
  birth_date: string | null;
  age: number | null;
  phone: string;
  email: string | null;
  notes: string | null;
  created_at: string;
  active_membership: Membership | null;
  last_visit_at: string | null;
}

export interface ClientInput {
  full_name: string;
  birth_date: string | null;
  phone: string;
  email: string | null;
  /** backend expects a string; send '' when empty */
  notes: string;
}

export interface WorkSlot {
  id?: number;
  weekday: number; // 0 = Mon .. 6 = Sun
  start_time: string;
  end_time: string;
}

export interface Trainer {
  id: number;
  full_name: string;
  specialization: string;
  phone: string;
  email: string | null;
  bio: string | null;
  is_active: boolean;
  schedule: WorkSlot[];
}

export interface TrainerInput {
  full_name: string;
  specialization: string;
  phone: string;
  email: string | null;
  bio: string;
  password?: string;
}

export interface Hall {
  id: number;
  name: string;
  capacity: number;
  description: string | null;
  is_active: boolean;
}
export type HallInput = Omit<Hall, 'id' | 'description'> & { description: string };

export interface TariffPlan {
  id: number;
  name: string;
  kind: TariffKind;
  duration_days: number;
  visits_limit: number | null;
  price: number;
  description: string | null;
  is_active: boolean;
}
export type TariffInput = Omit<TariffPlan, 'id' | 'description'> & { description: string };

export interface Visit {
  id: number;
  client_id: number;
  client_name: string;
  membership_id: number | null;
  check_in_at: string;
  check_out_at: string | null;
}

export type SessionKind = 'group' | 'individual';
export type SessionStatus = 'scheduled' | 'cancelled' | 'completed';

export interface Session {
  id: number;
  title: string;
  kind: SessionKind;
  trainer_id: number;
  trainer_name: string;
  hall_id: number;
  hall_name: string;
  start_at: string;
  end_at: string;
  capacity: number;
  booked_count: number;
  price: number;
  status: SessionStatus;
}

export interface SessionInput {
  title: string;
  kind: SessionKind;
  trainer_id: number;
  hall_id: number;
  start_at: string;
  end_at: string;
  capacity: number;
  price: number;
}

export type BookingStatus = 'booked' | 'cancelled' | 'attended' | 'missed';

export interface Booking {
  id: number;
  session_id: number;
  session_title: string;
  session_start_at: string;
  trainer_name: string;
  hall_name: string;
  client_id: number;
  client_name: string;
  status: BookingStatus;
  created_at: string;
}

export type PaymentMethod = 'cash' | 'card' | 'online';

export interface Payment {
  id: number;
  client_id: number;
  client_name: string;
  membership_id: number | null;
  booking_id: number | null;
  amount: number;
  method: PaymentMethod;
  purpose: string;
  paid_at: string;
}

export type NotificationKind = 'membership_expiring' | 'membership_expired' | 'booking' | 'info';
export type NotificationChannel = 'in_app' | 'email' | 'sms';

export interface Notification {
  id: number;
  client_id: number;
  client_name: string;
  kind: NotificationKind;
  message: string;
  channel: NotificationChannel;
  is_read: boolean;
  created_at: string;
}

export interface Settings {
  club_name: string;
  notify_days_before: number;
  open_time: string;
  close_time: string;
  notification_channels: string[];
}

export interface Dashboard {
  clients_total: number;
  active_memberships: number;
  visits_today: number;
  inside_now: number;
  income_month: number;
  expiring_soon: Membership[];
  upcoming_sessions: Session[];
}

export type ActivityLevel = 'high' | 'medium' | 'low' | 'none';

export interface ClientActivityRow {
  client_id: number;
  client_name: string;
  phone: string;
  membership_status: MembershipStatus | 'none' | string;
  tariff_name: string | null;
  end_date: string | null;
  visits_count: number;
  bookings_count: number;
  last_visit_at: string | null;
  activity: ActivityLevel;
}

export interface IncomeReport {
  period: 'month' | 'year';
  total: number;
  by_day_or_month: { label: string; amount: number }[];
  by_tariff: { tariff_name: string; amount: number; count: number }[];
  by_method: { method: PaymentMethod | string; amount: number }[];
}

export interface TrainerLoadRow {
  trainer_id: number;
  trainer_name: string;
  sessions_count: number;
  hours: number;
  booked_total: number;
  by_weekday: number[];
}

export interface HallLoadRow {
  hall_id: number;
  hall_name: string;
  sessions_count: number;
  hours: number;
  occupancy_percent: number;
  by_weekday: number[];
}
