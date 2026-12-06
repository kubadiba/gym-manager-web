import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Icon, type IconName } from '../components/Icon';
import { Button } from '../components/ui/Button';
import { useAuth } from '../auth/AuthContext';
import { useRouteFocus } from '../lib/hooks';
import { initials } from '../lib/format';
import { meApi } from '../api/endpoints';
import type { Role } from '../api/types';

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
  badgeKey?: 'unread';
}
interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV: Record<Role, NavGroup[]> = {
  admin: [
    {
      label: 'Щодня',
      items: [
        { to: '/admin', label: 'Огляд', icon: 'dashboard', end: true },
        { to: '/admin/visits', label: 'Відвідування', icon: 'door' },
        { to: '/admin/sessions', label: 'Розклад', icon: 'calendar' },
      ],
    },
    {
      label: 'Клуб',
      items: [
        { to: '/admin/clients', label: 'Клієнти', icon: 'users' },
        { to: '/admin/memberships', label: 'Абонементи', icon: 'card' },
        { to: '/admin/trainers', label: 'Тренери', icon: 'whistle' },
        { to: '/admin/halls', label: 'Зали', icon: 'building' },
        { to: '/admin/tariffs', label: 'Тарифні плани', icon: 'tag' },
      ],
    },
    {
      label: 'Фінанси та звіти',
      items: [
        { to: '/admin/payments', label: 'Платежі', icon: 'wallet' },
        { to: '/admin/reports', label: 'Звіти', icon: 'chart' },
        { to: '/admin/notifications', label: 'Сповіщення', icon: 'bell' },
        { to: '/admin/settings', label: 'Налаштування', icon: 'settings' },
      ],
    },
  ],
  trainer: [
    {
      label: 'Робота',
      items: [
        { to: '/trainer', label: 'Мій розклад', icon: 'calendar', end: true },
        { to: '/trainer/clients', label: 'Мої клієнти', icon: 'users' },
        { to: '/trainer/profile', label: 'Профіль', icon: 'user' },
      ],
    },
  ],
  client: [
    {
      label: 'Кабінет',
      items: [
        { to: '/client', label: 'Мій абонемент', icon: 'card', end: true },
        { to: '/client/schedule', label: 'Розклад і запис', icon: 'calendar' },
        { to: '/client/bookings', label: 'Мої записи', icon: 'list' },
        { to: '/client/visits', label: 'Відвідування', icon: 'door' },
        { to: '/client/notifications', label: 'Сповіщення', icon: 'bell', badgeKey: 'unread' },
        { to: '/client/profile', label: 'Профіль', icon: 'user' },
      ],
    },
  ],
};

const ROLE_LABEL: Record<Role, string> = { admin: 'Адміністратор', trainer: 'Тренер', client: 'Клієнт' };

function Brand() {
  return (
    <span className="brand__name">
      Пульс
      <span className="brand__sub">фітнес-клуб</span>
    </span>
  );
}

function BrandMark() {
  return (
    <span className="brand__mark" aria-hidden="true">
      <Icon name="pulse" size={20} />
    </span>
  );
}

export function AppShell({ role }: { role: Role }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const wasOpen = useRef(false);
  const closedByNav = useRef(false);
  const location = useLocation();
  useRouteFocus();

  useEffect(() => {
    if (wasOpen.current) closedByNav.current = true;
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const main = document.getElementById('main');
    main?.toggleAttribute('inert', open);
    document.querySelector('.topbar')?.toggleAttribute('inert', open);
    if (!open) {
      // drawer just closed by Escape or the close button: hand focus back to the toggle
      // after navigating, the route's h1 takes focus instead (main was inert while the drawer was open)
      if (wasOpen.current) document.getElementById(closedByNav.current ? 'page-title' : 'nav-toggle')?.focus();
      closedByNav.current = false;
      wasOpen.current = false;
      return;
    }
    wasOpen.current = true;
    document.querySelector<HTMLElement>('#sidebar .nav a')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const unread = useQuery({
    queryKey: ['me', 'notifications'],
    queryFn: meApi.notifications,
    enabled: role === 'client',
    select: (list) => list.filter((n) => !n.is_read).length,
  });

  const home = role === 'admin' ? '/admin' : role === 'trainer' ? '/trainer' : '/client';

  return (
    <>
      <a href="#main" className="skip-link">
        Перейти до вмісту
      </a>
      <div className="shell">
        <header className="topbar">
          <Button
            id="nav-toggle"
            variant="ghost"
            icon="menu"
            aria-label="Відкрити меню"
            aria-expanded={open}
            aria-controls="sidebar"
            onClick={() => setOpen(true)}
          />
          <NavLink to={home} className="brand">
            <BrandMark />
            <Brand />
          </NavLink>
        </header>

        {open && <button className="sidebar-scrim" aria-label="Закрити меню" tabIndex={-1} onClick={() => setOpen(false)} />}

        <aside id="sidebar" className="sidebar" data-open={open} aria-label="Бічна панель">
          <Button
            variant="ghost"
            size="sm"
            icon="x"
            className="sidebar__close"
            aria-label="Закрити меню"
            onClick={() => {
              setOpen(false);
            }}
          />
          <NavLink to={home} className="brand">
            <BrandMark />
            <Brand />
          </NavLink>
          <nav className="nav" aria-label="Основна навігація">
            {NAV[role].map((group) => (
              <div key={group.label}>
                <p className="nav__group-label" id={`nav-${group.label}`}>
                  {group.label}
                </p>
                <ul aria-labelledby={`nav-${group.label}`}>
                  {group.items.map((item) => (
                    <li key={item.to}>
                      <NavLink to={item.to} end={item.end}>
                        <Icon name={item.icon} />
                        <span>{item.label}</span>
                        {item.badgeKey === 'unread' && !!unread.data && (
                          <span className="nav__count">
                            {unread.data}
                            <span className="visually-hidden"> непрочитаних</span>
                          </span>
                        )}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
          {user && (
            <div className="sidebar__user">
              <span className="avatar" aria-hidden="true">
                {initials(user.full_name)}
              </span>
              <div className="sidebar__user-text">
                <div className="sidebar__user-name" title={user.full_name}>
                  {user.full_name}
                </div>
                <div className="sidebar__user-role">{ROLE_LABEL[user.role]}</div>
              </div>
              <Button variant="ghost" size="sm" icon="logout" aria-label="Вийти з акаунта" title="Вийти" onClick={() => logout()} />
            </div>
          )}
        </aside>

        <main id="main" className="main" tabIndex={-1}>
          <div className="main__inner">
            <Outlet />
          </div>
        </main>
      </div>
    </>
  );
}

export { Brand, BrandMark };
