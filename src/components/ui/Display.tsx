import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { Icon, type IconName } from '../Icon';
import { Button } from './Button';
import { errorMessage } from '../../api/client';
import type { Tone } from '../../lib/format';

/* ---------- Badge ---------- */
export function Badge({ tone = 'neutral', children, plain }: { tone?: Tone; children: ReactNode; plain?: boolean }) {
  return <span className={`badge${tone !== 'neutral' ? ` badge--${tone}` : ''}${plain ? ' badge--plain' : ''}`}>{children}</span>;
}

/* ---------- Card ---------- */
interface CardProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  flush?: boolean;
  children: ReactNode;
  className?: string;
  as?: 'section' | 'div';
  headingLevel?: 2 | 3;
}
export function Card({ title, subtitle, actions, flush, children, className, as = 'section', headingLevel = 2 }: CardProps) {
  const Tag = as;
  const H = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <Tag className={['card', flush && 'card--flush', className].filter(Boolean).join(' ')}>
      {(title || actions) && (
        <div className="card__header">
          <div>
            {title && <H className="card__title">{title}</H>}
            {subtitle && <p className="card__subtitle">{subtitle}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </Tag>
  );
}

/* ---------- Page header ---------- */
export function PageHeader({
  title,
  description,
  actions,
  back,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: ReactNode;
}) {
  return (
    <header className="page-header">
      {back}
      <div className="page-header__row">
        <div className="page-header__text">
          <h1 id="page-title" tabIndex={-1}>
            {title}
          </h1>
          {description && <p className="page-header__desc">{description}</p>}
        </div>
        {actions && <div className="page-header__actions">{actions}</div>}
      </div>
    </header>
  );
}

/* ---------- Empty / error / loading ---------- */
export function EmptyState({
  icon = 'inbox',
  title,
  text,
  action,
}: {
  icon?: IconName;
  title: string;
  text?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="state">
      <div className="state__icon">
        <Icon name={icon} size={22} />
      </div>
      <p className="state__title">{title}</p>
      {text && <p className="state__text">{text}</p>}
      {action && <div className="state__action">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="state state--error" role="alert">
      <div className="state__icon">
        <Icon name="alert" size={22} />
      </div>
      <p className="state__title">Не вдалося завантажити дані</p>
      <p className="state__text">{errorMessage(error)}</p>
      {onRetry && (
        <div className="state__action">
          <Button icon="refresh" onClick={onRetry}>
            Спробувати ще раз
          </Button>
        </div>
      )}
    </div>
  );
}

export function LoadingState({ label = 'Завантаження…' }: { label?: string }) {
  return (
    <div className="state" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <p className="state__text">{label}</p>
    </div>
  );
}

/**
 * Renders loading / error / empty / data states of a TanStack query in one place.
 */
export function QueryView<T>({
  query,
  empty,
  isEmpty,
  loadingLabel,
  children,
}: {
  query: UseQueryResult<T>;
  empty?: ReactNode;
  isEmpty?: (data: T) => boolean;
  loadingLabel?: string;
  children: (data: T) => ReactNode;
}) {
  if (query.isPending) return <LoadingState label={loadingLabel} />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  const data = query.data as T;
  const emptyCheck = isEmpty ?? ((d: T) => Array.isArray(d) && d.length === 0);
  if (empty && emptyCheck(data)) return <>{empty}</>;
  return <>{children(data)}</>;
}

/* ---------- Meter ---------- */
export function Meter({ value, max, label, tone }: { value: number; max: number; label: string; tone?: 'warning' | 'danger' }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div
      className={`meter${tone ? ` meter--${tone}` : ''}`}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
    >
      <div className="meter__fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

/* ---------- Callout ---------- */
export function Callout({
  tone = 'neutral',
  icon,
  title,
  children,
  action,
}: {
  tone?: Tone;
  icon?: IconName;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
}) {
  const fallbackIcon: IconName = tone === 'danger' || tone === 'warning' ? 'warning' : tone === 'success' ? 'checkCircle' : 'info';
  return (
    <div className={`callout${tone !== 'neutral' ? ` callout--${tone}` : ''}`}>
      <Icon name={icon ?? fallbackIcon} />
      <div className="callout__body">
        {title && <p className="callout__title">{title}</p>}
        {children}
      </div>
      {action}
    </div>
  );
}

/* ---------- Table ---------- */
export function Table({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <div className="table-wrap" role="region" aria-label={caption} tabIndex={0}>
      <table className="table">
        <caption className="visually-hidden">{caption}</caption>
        {children}
      </table>
    </div>
  );
}
