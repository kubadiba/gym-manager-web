import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Brand, BrandMark } from '../../layouts/AppShell';

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth">
      <aside className="auth__aside">
        <Link to="/" className="brand" style={{ color: 'inherit' }}>
          <BrandMark />
          <Brand />
        </Link>
        <p className="auth__tagline">
          Клієнти, абонементи, тренування й звіти — <em>в одному ритмі.</em>
        </p>
        <p className="auth__aside-foot">
          Шукаєте абонемент? <Link to="/tariffs">Переглянути тарифи</Link>
        </p>
      </aside>
      <main id="main" className="auth__main">
        <div className="auth__panel">{children}</div>
      </main>
    </div>
  );
}
