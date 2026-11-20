import { EmptyState } from '../components/ui/Display';
import { ButtonLink } from '../components/ui/Button';
import { usePageTitle } from '../lib/hooks';

export function NotFoundPage() {
  usePageTitle('Сторінку не знайдено');
  return (
    <main id="main" className="public__main">
      <h1 className="visually-hidden">Сторінку не знайдено</h1>
      <EmptyState
        icon="search"
        title="Сторінку не знайдено"
        text="Можливо, адресу введено з помилкою або сторінку переміщено."
        action={
          <ButtonLink to="/" variant="primary">
            Повернутися на головну
          </ButtonLink>
        }
      />
    </main>
  );
}
