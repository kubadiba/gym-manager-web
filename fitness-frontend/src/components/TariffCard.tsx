import type { ReactNode } from 'react';
import type { TariffPlan } from '../api/types';
import { fmt, labels, plural } from '../lib/format';
import { Icon } from './Icon';
import { Badge } from './ui/Display';

export function tariffFacts(t: TariffPlan): string[] {
  const facts = [`Діє ${plural(t.duration_days, ['день', 'дні', 'днів'])}`];
  facts.push(t.visits_limit ? plural(t.visits_limit, ['відвідування', 'відвідування', 'відвідувань']) : 'Без обмеження відвідувань');
  return facts;
}

export function TariffCard({ tariff, action }: { tariff: TariffPlan; action?: ReactNode }) {
  return (
    <article className="card tariff" aria-labelledby={`tariff-${tariff.id}`}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h3 id={`tariff-${tariff.id}`}>{tariff.name}</h3>
        <Badge tone="accent" plain>
          {labels.tariffKind[tariff.kind]}
        </Badge>
      </div>
      <p className="tariff__price">{fmt.money(tariff.price)}</p>
      <ul className="tariff__facts">
        {tariffFacts(tariff).map((f) => (
          <li key={f}>
            <Icon name="check" size={16} />
            {f}
          </li>
        ))}
      </ul>
      <p className="tariff__desc">{tariff.description || ''}</p>
      {action}
    </article>
  );
}
