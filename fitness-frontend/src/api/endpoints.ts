import { http, request } from './client';
import type {
  AuthResponse,
  Booking,
  Client,
  ClientActivityRow,
  ClientInput,
  Dashboard,
  Hall,
  HallInput,
  HallLoadRow,
  IncomeReport,
  Membership,
  MembershipStatus,
  Notification,
  Payment,
  PaymentMethod,
  Session,
  SessionInput,
  SessionKind,
  Settings,
  TariffInput,
  TariffPlan,
  Trainer,
  TrainerInput,
  TrainerLoadRow,
  User,
  Visit,
  WorkSlot,
} from './types';

export const authApi = {
  login: (email: string, password: string) =>
    request<AuthResponse>('POST', '/auth/login', { body: { email, password }, auth: false }),
  register: (body: { email: string; password: string; full_name: string; phone: string; birth_date: string }) =>
    request<AuthResponse>('POST', '/auth/register', { body, auth: false }),
  me: () => http.get<User>('/auth/me'),
};

export const clientsApi = {
  list: (q: { search?: string; status?: '' | 'active' | 'expired' | 'none' } = {}) => http.get<Client[]>('/clients', q),
  get: (id: number) => http.get<Client>(`/clients/${id}`),
  create: (body: ClientInput) => http.post<Client>('/clients', body),
  update: (id: number, body: ClientInput) => http.put<Client>(`/clients/${id}`, body),
  remove: (id: number) => http.del(`/clients/${id}`),
  memberships: (id: number) => http.get<Membership[]>(`/clients/${id}/memberships`),
  visits: (id: number) => http.get<Visit[]>(`/clients/${id}/visits`),
  bookings: (id: number) => http.get<Booking[]>(`/clients/${id}/bookings`),
};

export const trainersApi = {
  list: () => http.get<Trainer[]>('/trainers'),
  get: (id: number) => http.get<Trainer>(`/trainers/${id}`),
  create: (body: TrainerInput) => http.post<Trainer>('/trainers', body),
  update: (id: number, body: TrainerInput) => http.put<Trainer>(`/trainers/${id}`, body),
  remove: (id: number) => http.del(`/trainers/${id}`),
  setSchedule: (id: number, slots: Omit<WorkSlot, 'id'>[]) => http.put<Trainer>(`/trainers/${id}/schedule`, slots),
  clients: (id: number) => http.get<Client[]>(`/trainers/${id}/clients`),
  sessions: (id: number, q: { date_from?: string; date_to?: string } = {}) =>
    http.get<Session[]>(`/trainers/${id}/sessions`, q),
};

export const hallsApi = {
  list: () => http.get<Hall[]>('/halls'),
  create: (body: HallInput) => http.post<Hall>('/halls', body),
  update: (id: number, body: HallInput) => http.put<Hall>(`/halls/${id}`, body),
  remove: (id: number) => http.del(`/halls/${id}`),
};

export const tariffsApi = {
  list: (activeOnly = false) => http.get<TariffPlan[]>('/tariffs', { active_only: activeOnly }),
  create: (body: TariffInput) => http.post<TariffPlan>('/tariffs', body),
  update: (id: number, body: TariffInput) => http.put<TariffPlan>(`/tariffs/${id}`, body),
  remove: (id: number) => http.del(`/tariffs/${id}`),
};

export const membershipsApi = {
  list: (q: { status?: MembershipStatus | ''; client_id?: number } = {}) => http.get<Membership[]>('/memberships', q),
  create: (body: { client_id: number; tariff_plan_id: number; start_date?: string; method: PaymentMethod }) =>
    http.post<Membership>('/memberships', body),
  freeze: (id: number, days: number) => http.post<Membership>(`/memberships/${id}/freeze`, { days }),
  unfreeze: (id: number) => http.post<Membership>(`/memberships/${id}/unfreeze`),
  cancel: (id: number) => http.post<Membership>(`/memberships/${id}/cancel`),
};

export const visitsApi = {
  list: (q: { date?: string; client_id?: number } = {}) => http.get<Visit[]>('/visits', q),
  checkIn: (client_id: number) => http.post<Visit>('/visits/check-in', { client_id }),
  checkOut: (id: number) => http.post<Visit>(`/visits/${id}/check-out`),
};

export const sessionsApi = {
  list: (q: { date_from?: string; date_to?: string; trainer_id?: number; hall_id?: number; kind?: SessionKind | '' } = {}) =>
    http.get<Session[]>('/sessions', q),
  create: (body: SessionInput) => http.post<Session>('/sessions', body),
  update: (id: number, body: SessionInput) => http.put<Session>(`/sessions/${id}`, body),
  cancel: (id: number) => http.post<Session>(`/sessions/${id}/cancel`),
  bookings: (id: number) => http.get<Booking[]>(`/sessions/${id}/bookings`),
  book: (id: number, client_id?: number) =>
    http.post<Booking>(`/sessions/${id}/book`, client_id ? { client_id } : {}),
};

export const bookingsApi = {
  cancel: (id: number) => http.post<Booking>(`/bookings/${id}/cancel`),
  attendance: (id: number, status: 'attended' | 'missed') => http.post<Booking>(`/bookings/${id}/attendance`, { status }),
};

export const paymentsApi = {
  list: (q: { date_from?: string; date_to?: string } = {}) => http.get<Payment[]>('/payments', q),
};

export const notificationsApi = {
  list: (q: { client_id?: number } = {}) => http.get<Notification[]>('/notifications', q),
  runExpiryCheck: () => http.post<{ created: number }>('/notifications/run-expiry-check'),
};

export const meApi = {
  client: () => http.get<Client>('/me/client'),
  updateClient: (body: { full_name: string; phone: string; birth_date: string | null }) =>
    http.put<Client>('/me/client', body),
  memberships: () => http.get<Membership[]>('/me/memberships'),
  buyMembership: (tariff_plan_id: number) => http.post<Membership>('/me/memberships', { tariff_plan_id }),
  visits: () => http.get<Visit[]>('/me/visits'),
  bookings: () => http.get<Booking[]>('/me/bookings'),
  /** Backend stores one row per channel (in_app, email…); the cabinet shows the in-app copy only. */
  notifications: () =>
    http.get<Notification[]>('/me/notifications').then((list) => list.filter((n) => n.channel === 'in_app')),
  markRead: (id: number) => http.post<Notification>(`/me/notifications/${id}/read`),
};

export const reportsApi = {
  dashboard: () => http.get<Dashboard>('/reports/dashboard'),
  clientActivity: (q: { date_from?: string; date_to?: string }) =>
    http.get<ClientActivityRow[]>('/reports/client-activity', q),
  income: (q: { period: 'month' | 'year'; year: number; month?: number }) =>
    http.get<IncomeReport>('/reports/income', q),
  trainerLoad: (q: { date_from?: string; date_to?: string }) => http.get<TrainerLoadRow[]>('/reports/trainer-load', q),
  hallLoad: (q: { date_from?: string; date_to?: string }) => http.get<HallLoadRow[]>('/reports/hall-load', q),
};

export const settingsApi = {
  get: () => http.get<Settings>('/settings'),
  update: (body: Settings) => http.put<Settings>('/settings', body),
};
