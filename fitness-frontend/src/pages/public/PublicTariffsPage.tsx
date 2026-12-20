import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { tariffsApi } from '../../api/endpoints';
import { Brand, BrandMark } from '../../layouts/AppShell';
import { TariffCard } from '../../components/TariffCard';
import { EmptyState, QueryView } from '../../components/ui/Display';
import { ButtonLink } from '../../components/ui/Button';
import { useAuth, homeFor } from '../../auth/AuthContext';
import { usePageTitle } from '../../lib/hooks';

export function PublicTariffsPage() {
  usePageTitle('Тарифи');
  const { user } = useAuth();
  const q = useQuery({ queryKey: ['tariffs', 'public'], queryFn: () => tariffsApi.list(true) });

  return (
    <div className="public">
      <header className="public__bar">
        <Link to="/" className="brand" style={{ color: 'inherit' }}>
          <BrandMark />
          <Brand />
        </Link>
        <div className="row">
          {user ? (
            <ButtonLink to={homeFor(user.role)} variant="primary">
              Перейти до кабінету
            </ButtonLink>
          ) : (
            <>
              <ButtonLink to="/login" variant="ghost" className="on-dark">
                Увійти
              </ButtonLink>
              <ButtonLink to="/register" variant="primary">
                Зареєструватися
              </ButtonLink>
            </>
          )}
        </div>
      </header>
      <main id="main" className="public__main">
        <header className="page-header">
          <h1>Тарифні плани</h1>
          <p className="page-header__desc">
            Оберіть формат, який підходить саме вам: разове відвідування, пакет занять або безлімітний абонемент.
            Купити абонемент можна онлайн після реєстрації.
          </p>
        </header>
        <QueryView
          query={q}
          loadingLabel="Завантажуємо тарифи…"
          empty={<EmptyState icon="tag" title="Тарифів поки немає" text="Клуб ще не опублікував тарифні плани. Завітайте пізніше." />}
        >
          {(list) => (
            <div className="cards">
              {list.map((t) => (
                <TariffCard
                  key={t.id}
                  tariff={t}
                  action={
                    !user && (
                      <ButtonLink to="/register" variant="secondary" block>
                        Зареєструватися й купити
                      </ButtonLink>
                    )
                  }
                />
              ))}
            </div>
          )}
        </QueryView>
      </main>
    </div>
  );
}
