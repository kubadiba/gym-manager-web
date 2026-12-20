import { Navigate, Route, Routes } from 'react-router-dom';
import { homeFor, useAuth } from './auth/AuthContext';
import { RequireRole } from './auth/RequireRole';
import { AppShell } from './layouts/AppShell';
import { LoadingState } from './components/ui/Display';
import { LoginPage } from './pages/public/LoginPage';
import { RegisterPage } from './pages/public/RegisterPage';
import { PublicTariffsPage } from './pages/public/PublicTariffsPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ClientsPage } from './pages/admin/clients/ClientsPage';
import { ClientDetailPage } from './pages/admin/clients/ClientDetailPage';
import { TrainersPage } from './pages/admin/trainers/TrainersPage';
import { TrainerDetailPage } from './pages/admin/trainers/TrainerDetailPage';
import { HallsPage } from './pages/admin/HallsPage';
import { TariffsPage } from './pages/admin/TariffsPage';
import { MembershipsPage } from './pages/admin/memberships/MembershipsPage';
import { VisitsPage } from './pages/admin/VisitsPage';
import { SessionsPage } from './pages/admin/sessions/SessionsPage';
import { DashboardPage } from './pages/admin/DashboardPage';
import { PaymentsPage } from './pages/admin/PaymentsPage';
import { NotificationsPage } from './pages/admin/NotificationsPage';
import { ReportsPage } from './pages/admin/ReportsPage';
import { SettingsPage } from './pages/admin/SettingsPage';
import { ClientHomePage } from './pages/client/ClientHomePage';
import { TrainerClientsPage, TrainerProfilePage, TrainerSchedulePage } from './pages/trainer/TrainerPages';
import { BuyMembershipPage } from './pages/client/BuyMembershipPage';
import { ClientSchedulePage } from './pages/client/ClientSchedulePage';
import {
  ClientBookingsPage,
  ClientNotificationsPage,
  ClientProfilePage,
  ClientVisitsPage,
} from './pages/client/ClientPages';

function RootRedirect() {
  const { user, initializing } = useAuth();
  if (initializing) return <LoadingState label="Перевіряємо сесію…" />;
  return <Navigate to={user ? homeFor(user.role) : '/login'} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/tariffs" element={<PublicTariffsPage />} />

      <Route
        path="/admin"
        element={
          <RequireRole role="admin">
            <AppShell role="admin" />
          </RequireRole>
        }
      >
        <Route path="clients" element={<ClientsPage />} />
        <Route path="clients/:id" element={<ClientDetailPage />} />
        <Route path="trainers" element={<TrainersPage />} />
        <Route path="trainers/:id" element={<TrainerDetailPage />} />
        <Route path="halls" element={<HallsPage />} />
        <Route path="tariffs" element={<TariffsPage />} />
        <Route path="memberships" element={<MembershipsPage />} />
        <Route path="visits" element={<VisitsPage />} />
        <Route path="sessions" element={<SessionsPage />} />
        <Route index element={<DashboardPage />} />
        <Route path="payments" element={<PaymentsPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>

      <Route
        path="/trainer"
        element={
          <RequireRole role="trainer">
            <AppShell role="trainer" />
          </RequireRole>
        }
      >
        <Route index element={<TrainerSchedulePage />} />
        <Route path="clients" element={<TrainerClientsPage />} />
        <Route path="profile" element={<TrainerProfilePage />} />
      </Route>

      <Route
        path="/client"
        element={
          <RequireRole role="client">
            <AppShell role="client" />
          </RequireRole>
        }
      >
        <Route index element={<ClientHomePage />} />
        <Route path="buy" element={<BuyMembershipPage />} />
        <Route path="schedule" element={<ClientSchedulePage />} />
        <Route path="bookings" element={<ClientBookingsPage />} />
        <Route path="visits" element={<ClientVisitsPage />} />
        <Route path="notifications" element={<ClientNotificationsPage />} />
        <Route path="profile" element={<ClientProfilePage />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
