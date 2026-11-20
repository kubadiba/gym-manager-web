import { useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { homeFor, useAuth } from '../../auth/AuthContext';
import { Button } from '../../components/ui/Button';
import { Field, FormAlert, Input, focusFirstInvalid } from '../../components/ui/Field';
import { Callout } from '../../components/ui/Display';
import { errorMessage } from '../../api/client';
import { usePageTitle } from '../../lib/hooks';
import { AuthLayout } from './AuthLayout';

const DEMO = [
  { label: 'Адміністратор', email: 'admin@club.ua', password: 'admin123' },
  { label: 'Тренер', email: 'trainer@club.ua', password: 'trainer123' },
  { label: 'Клієнт', email: 'client@club.ua', password: 'client123' },
];

export function LoginPage() {
  usePageTitle('Вхід');
  const { user, login, sessionExpired } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const formRef = useRef<HTMLFormElement>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={homeFor(user.role)} replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) next.email = 'Введіть email у форматі name@example.com';
    if (!password) next.password = 'Введіть пароль';
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) return focusFirstInvalid(formRef.current);
    setBusy(true);
    try {
      const u = await login(email.trim(), password);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from.startsWith(homeFor(u.role)) ? from : homeFor(u.role), { replace: true });
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      <h1>Вхід до системи</h1>
      <p className="muted">Увійдіть, щоб керувати клубом або своїм абонементом.</p>
      {sessionExpired && (
        <div style={{ marginTop: 'var(--space-4)' }}>
          <Callout tone="warning" title="Сесія завершилася">
            Увійдіть ще раз, щоб продовжити.
          </Callout>
        </div>
      )}
      <form ref={formRef} className="form" onSubmit={onSubmit} noValidate>
        <FormAlert message={formError} />
        <Field label="Email" error={errors.email} required>
          <Input
            type="email"
            name="email"
            autoComplete="username"
            inputMode="email"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field label="Пароль" error={errors.password} required>
          <Input
            type="password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <Button type="submit" variant="primary" block loading={busy} icon="login">
          Увійти
        </Button>
      </form>
      <p className="auth__switch">
        Ще не маєте акаунта? <Link to="/register">Зареєструватися</Link>
      </p>
      <div className="demo-creds">
        <strong>Демо-доступи</strong>
        <ul>
          {DEMO.map((d) => (
            <li key={d.email}>
              <button
                type="button"
                onClick={() => {
                  setEmail(d.email);
                  setPassword(d.password);
                  setErrors({});
                }}
              >
                Заповнити як: {d.label}
              </button>{' '}
              <span className="muted">
                {d.email} / {d.password}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </AuthLayout>
  );
}
