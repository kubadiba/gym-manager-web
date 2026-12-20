import { useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { homeFor, useAuth } from '../../auth/AuthContext';
import { Button } from '../../components/ui/Button';
import { Field, FormAlert, Input, focusFirstInvalid } from '../../components/ui/Field';
import { ApiError, errorMessage } from '../../api/client';
import { usePageTitle } from '../../lib/hooks';
import { today } from '../../lib/format';
import { validatePhone } from '../../lib/validation';
import { AuthLayout } from './AuthLayout';

type Form = { full_name: string; email: string; phone: string; birth_date: string; password: string };
type Errors = Partial<Record<keyof Form, string>>;

export function RegisterPage() {
  usePageTitle('Реєстрація');
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const formRef = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState<Form>({ full_name: '', email: '', phone: '', birth_date: '', password: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={homeFor(user.role)} replace />;

  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  function validate(): Errors {
    const e: Errors = {};
    if (form.full_name.trim().split(/\s+/).length < 2) e.full_name = 'Введіть прізвище та імʼя';
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = 'Введіть email у форматі name@example.com';
    const p = validatePhone(form.phone);
    if (p) e.phone = p;
    if (!form.birth_date) e.birth_date = 'Вкажіть дату народження';
    else if (form.birth_date >= today()) e.birth_date = 'Дата народження має бути в минулому';
    if (form.password.length < 6) e.password = 'Пароль має містити щонайменше 6 символів';
    return e;
  }

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    setFormError(null);
    if (Object.keys(e).length) return focusFirstInvalid(formRef.current);
    setBusy(true);
    try {
      const u = await register({ ...form, full_name: form.full_name.trim(), email: form.email.trim() });
      navigate(homeFor(u.role), { replace: true });
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors as Errors);
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      <h1>Реєстрація клієнта</h1>
      <p className="muted">Створіть акаунт, щоб купувати абонементи онлайн і записуватися на тренування.</p>
      <form ref={formRef} className="form" onSubmit={onSubmit} noValidate>
        <FormAlert message={formError} />
        <Field label="Прізвище та імʼя" error={errors.full_name} required>
          <Input name="full_name" autoComplete="name" placeholder="Коваленко Олена" value={form.full_name} onChange={set('full_name')} />
        </Field>
        <Field label="Email" error={errors.email} required>
          <Input type="email" name="email" autoComplete="email" inputMode="email" placeholder="name@example.com" value={form.email} onChange={set('email')} />
        </Field>
        <div className="form-grid">
          <Field label="Телефон" error={errors.phone} required>
            <Input type="tel" name="phone" autoComplete="tel" inputMode="tel" placeholder="+380 67 123 45 67" value={form.phone} onChange={set('phone')} />
          </Field>
          <Field label="Дата народження" error={errors.birth_date} required>
            <Input type="date" name="birth_date" autoComplete="bday" max={today()} value={form.birth_date} onChange={set('birth_date')} />
          </Field>
        </div>
        <Field label="Пароль" error={errors.password} hint="Щонайменше 6 символів" required>
          <Input type="password" name="password" autoComplete="new-password" value={form.password} onChange={set('password')} />
        </Field>
        <Button type="submit" variant="primary" block loading={busy}>
          Створити акаунт
        </Button>
      </form>
      <p className="auth__switch">
        Уже маєте акаунт? <Link to="/login">Увійти</Link>
      </p>
    </AuthLayout>
  );
}
