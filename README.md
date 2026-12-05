# Фітнес-клуб — інформаційна система (backend)

Курсовий проєкт «Система управління фітнес-клубом»: REST API на **FastAPI + SQLAlchemy 2 + SQLite**
з багатошаровою архітектурою та GoF-патернами (Repository, Unit of Work, Factory Method, Strategy,
Chain of Responsibility, Observer, Template Method, Facade, Singleton, Adapter).

Функції: облік клієнтів і абонементів, тарифні плани, реєстрація відвідувань, тренери з графіком
роботи, розклад занять із перевіркою конфліктів, запис на групові та індивідуальні заняття,
оплати, автоматичні повідомлення про завершення абонемента (щогодини), звіти (активність
клієнтів, доходи за місяць/рік, завантаженість тренерів і залів), налаштування клубу.

Документація: [docs/architecture.md](docs/architecture.md) (архітектура, патерни, GRASP, SOLID),
[docs/use-case.puml](docs/use-case.puml), [docs/class-diagram.puml](docs/class-diagram.puml).
Контракт API для фронтенду — [docs/api-contract.md](docs/api-contract.md).

## Вимоги

* Python 3.12+

## Встановлення

```powershell
cd fitness-backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1        # Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
```

## Демонстраційні дані

```powershell
python -m app.seed
```

Скрипт видаляє та створює заново базу `fitness.db` і заповнює її: 16 клієнтів, 4 тренери з
графіками, 3 зали, 5 активних тарифів (+1 архівний), ~3 місяці відвідувань та оплат, заняття за
останні 4 тижні та на 2 тижні вперед із записами, повідомлення.

| Роль | Email | Пароль |
|---|---|---|
| Адміністратор | `admin@club.ua` | `admin123` |
| Тренер | `trainer@club.ua` | `trainer123` |
| Клієнт | `client@club.ua` | `client123` |

## Запуск

```powershell
uvicorn app.main:app --reload --port 8000
```

* API: `http://localhost:8000/api`
* Swagger UI: <http://localhost:8000/docs>, ReDoc: <http://localhost:8000/redoc>
* CORS дозволено для фронтенду `http://localhost:5173`.

Під час старту створюються таблиці (якщо їх немає) і запускається фоновий планувальник, який
одразу та далі щогодини перевіряє терміни абонементів. Перевірку можна запустити вручну:
`POST /api/notifications/run-expiry-check`.

## Налаштування (змінні середовища / `.env`)

| Змінна | За замовчуванням | Опис |
|---|---|---|
| `FITNESS_DATABASE_URL` | `sqlite:///./fitness.db` | Рядок підключення до БД |
| `FITNESS_JWT_SECRET` | dev-ключ | Секрет для підпису JWT |
| `FITNESS_ACCESS_TOKEN_EXPIRE_MINUTES` | `720` | Час життя токена |
| `FITNESS_EXPIRY_CHECK_INTERVAL_SECONDS` | `3600` | Період перевірки абонементів |
| `FITNESS_ENABLE_SCHEDULER` | `true` | Вмикає фоновий планувальник |
| `FITNESS_CORS_ORIGINS` | `["http://localhost:5173","http://127.0.0.1:5173"]` | Дозволені origin-и (JSON) |

Налаштування клубу (назва, години роботи, за скільки днів попереджати, канали повідомлень)
зберігаються в БД і змінюються через `GET/PUT /api/settings`.

## Тести

```powershell
pytest
```

Тести використовують тимчасову SQLite-базу й покривають автентифікацію та ролі, фабрику й
політики абонементів, ланцюг перевірок входу, конфлікти розкладу та записи, повідомлення
(Observer/Adapter, відсутність дублікатів), звіти та seed.

## Структура

```
app/
  main.py              фабрика застосунку, CORS, роутери /api, планувальник
  core/                конфігурація (Singleton), БД, безпека (JWT, bcrypt), залежності, EventBus
  models/              ORM-сутності
  schemas/             Pydantic DTO
  repositories/        BaseRepository[T], конкретні репозиторії, UnitOfWork
  services/            бізнес-логіка (сервіс на агрегат), ReportFacade, планувальник
  domain/              membership (Factory+Strategy), checkin (Chain), notifications
                       (Observer, Strategy, Adapter), reports (Template Method), scheduling
  api/routers/         REST-контролери
  seed.py              демонстраційні дані
tests/                 pytest
docs/                  UML (PlantUML), architecture.md
```
