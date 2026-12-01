import { useState } from 'react';
import { fmt } from '../lib/format';

/**
 * Hand-made SVG charts (no chart library). Single-series magnitude only, so one
 * accent hue; sequential heatmap uses one hue light→dark. Values never rely on color:
 * every chart has a tooltip readout and a table view.
 */

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * p;
}

/** Vertical bars with a rounded 4px data end, 2px gaps, recessive grid, hover/focus readout. */
export function BarChart({
  data,
  label,
  format = (v) => fmt.money(v),
  height = 220,
}: {
  data: { label: string; value: number }[];
  label: string;
  format?: (v: number) => string;
  height?: number;
}) {
  const [active, setActive] = useState<number | null>(null);
  const W = 720;
  const H = height;
  const pad = { top: 12, right: 8, bottom: 28, left: 56 };
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;
  const slot = innerW / Math.max(1, data.length);
  const barW = Math.max(2, Math.min(36, slot - 2));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const labelEvery = Math.ceil(data.length / 12);
  const shown = active != null ? data[active] : null;

  return (
    <figure className="chart-figure" style={{ margin: 0 }}>
      <div className="chart-tooltip" aria-live="polite">
        {shown ? (
          <>
            <strong>{shown.label}</strong>: {format(shown.value)}
          </>
        ) : (
          'Наведіть на стовпчик або виберіть його клавішею Tab, щоб побачити суму.'
        )}
      </div>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={label} onMouseLeave={() => setActive(null)}>
        {ticks.map((t) => {
          const y = pad.top + innerH - (t / max) * innerH;
          return (
            <g key={t} aria-hidden="true">
              <line className="chart__grid" x1={pad.left} x2={W - pad.right} y1={y} y2={y} strokeWidth={1} />
              <text x={pad.left - 8} y={y + 4} textAnchor="end">
                {new Intl.NumberFormat('uk-UA', { notation: 'compact', maximumFractionDigits: 1 }).format(t)}
              </text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const h = (d.value / max) * innerH;
          const x = pad.left + i * slot + (slot - barW) / 2;
          const y = pad.top + innerH - h;
          const r = Math.min(4, barW / 2, h);
          // rounded top corners only, square at the baseline
          const path =
            h <= 0
              ? ''
              : `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${y + h} Z`;
          return (
            <g key={d.label + i}>
              {/* hit target larger than the mark */}
              <rect
                x={pad.left + i * slot}
                y={pad.top}
                width={slot}
                height={innerH}
                fill="transparent"
                tabIndex={0}
                role="img"
                aria-label={`${d.label}: ${format(d.value)}`}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
              />
              {path && <path d={path} className="chart__bar" data-active={active === i} pointerEvents="none" />}
              {i % labelEvery === 0 && (
                <text x={pad.left + i * slot + slot / 2} y={H - 8} textAnchor="middle" aria-hidden="true">
                  {d.label}
                </text>
              )}
            </g>
          );
        })}
        <line x1={pad.left} x2={W - pad.right} y1={pad.top + innerH} y2={pad.top + innerH} stroke="var(--color-border)" strokeWidth={1} aria-hidden="true" />
      </svg>
      <DataTableToggle caption={label} rows={data.map((d) => [d.label, format(d.value)])} headers={['Період', 'Сума']} />
    </figure>
  );
}

/** Horizontal bars for ranked categories, values direct-labelled at the end. */
export function HBarList({ data, format, label }: { data: { label: string; value: number; sub?: string }[]; format: (v: number) => string; label: string }) {
  const max = Math.max(0, ...data.map((d) => d.value)) || 1;
  return (
    <ul className="stack stack--sm" aria-label={label} style={{ listStyle: 'none', margin: 0, padding: 0 }}>
      {data.map((d) => (
        <li key={d.label} className="hbar">
          <span className="hbar__label" title={d.label}>
            {d.label}
          </span>
          <span className="hbar__track" aria-hidden="true">
            <span className="hbar__fill" style={{ display: 'block', width: `${(d.value / max) * 100}%` }} />
          </span>
          <span className="hbar__value">
            {format(d.value)}
            {d.sub && <span className="cell-sub">{d.sub}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Weekday heatmap: rows = entities, columns = Mon..Sun hours. Numbers printed in each cell. */
export function WeekdayHeatmap({ rows, caption }: { rows: { label: string; values: number[] }[]; caption: string }) {
  const max = Math.max(0, ...rows.flatMap((r) => r.values));
  const level = (v: number) => (v <= 0 || max <= 0 ? 0 : Math.min(5, Math.max(1, Math.ceil((v / max) * 5))));
  const days = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];
  return (
    <div className="table-wrap" role="region" aria-label={caption} tabIndex={0}>
      <table className="heatmap">
        <caption className="visually-hidden">{caption}, години за днями тижня</caption>
        <thead>
          <tr>
            <td />
            {days.map((d) => (
              <th key={d} scope="col">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              {r.values.map((v, i) => (
                <td key={i} data-level={level(v)} title={`${r.label}, ${days[i]}: ${fmt.number(v)} год`}>
                  {v > 0 ? fmt.number(v) : '·'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="legend" style={{ marginTop: 'var(--space-2)' }} aria-hidden="true">
        <span>Менше</span>
        {[0, 1, 2, 3, 4, 5].map((l) => (
          <span key={l} className="legend__swatch" style={{ background: `var(--color-heat-${l})`, border: '1px solid var(--color-border-subtle)' }} />
        ))}
        <span>Більше годин</span>
      </div>
    </div>
  );
}

export function DataTableToggle({ caption, headers, rows }: { caption: string; headers: string[]; rows: string[][] }) {
  return (
    <details className="chart-table">
      <summary>Показати дані таблицею</summary>
      <div className="table-wrap">
        <table className="table">
          <caption className="visually-hidden">{caption}</caption>
          <thead>
            <tr>
              {headers.map((h, i) => (
                <th key={h} scope="col" className={i > 0 ? 'num' : undefined}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j} className={j > 0 ? 'num' : undefined}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
