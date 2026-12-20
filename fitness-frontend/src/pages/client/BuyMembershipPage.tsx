import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { meApi, tariffsApi } from '../../api/endpoints';
import type { TariffPlan } from '../../api/types';
import { Button } from '../../components/ui/Button';
import { EmptyState, PageHeader, QueryView } from '../../components/ui/Display';
import { ConfirmDialog } from '../../components/ui/Dialog';
import { useToast } from '../../components/ui/Toast';
import { Icon } from '../../components/Icon';
import { TariffCard, tariffFacts } from '../../components/TariffCard';
import { usePageTitle } from '../../lib/hooks';
import { fmt } from '../../lib/format';

export function BuyMembershipPage() {
  usePageTitle('Купити абонемент');
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ['tariffs', 'active'], queryFn: () => tariffsApi.list(true) });
  const [selected, setSelected] = useState<TariffPlan | null>(null);

  return (
    <>
      <PageHeader
        back={
          <Link to="/client" className="back-link">
            <Icon name="arrowLeft" size={16} /> Мій абонемент
          </Link>
        }
        title="Купити абонемент"
        description="Оплата онлайн. Абонемент почне діяти з сьогоднішнього дня."
      />
      <QueryView query={q} empty={<EmptyState icon="tag" title="Тарифів у продажу немає" text="Зверніться на рецепцію клубу." />}>
        {(list) => (
          <div className="cards">
            {list.map((t) => (
              <TariffCard
                key={t.id}
                tariff={t}
                action={
                  <Button variant="secondary" block onClick={() => setSelected(t)} aria-label={`Купити за ${fmt.money(t.price)}: ${t.name}`}>
                    Купити за {fmt.money(t.price)}
                  </Button>
                }
              />
            ))}
          </div>
        )}
      </QueryView>
      <ConfirmDialog
        open={!!selected}
        tone="primary"
        dismissLabel="Обрати інший тариф"
        title={`Купити «${selected?.name ?? ''}»?`}
        message={
          selected && (
            <>
              <p>{tariffFacts(selected).join(' · ')}.</p>
              <p style={{ marginTop: 'var(--space-2)' }}>
                До сплати: <strong className="num">{fmt.money(selected.price)}</strong>. Оплата онлайн.
              </p>
            </>
          )
        }
        confirmLabel={selected ? `Оплатити ${fmt.money(selected.price)}` : 'Оплатити'}
        onConfirm={async () => {
          const m = await meApi.buyMembership(selected!.id);
          qc.invalidateQueries({ queryKey: ['me'] });
          toast.success(`Абонемент «${m.tariff_name}» оформлено. Діє до ${fmt.date(m.end_date)}`);
          navigate('/client');
        }}
        onClose={() => setSelected(null)}
      />
    </>
  );
}
