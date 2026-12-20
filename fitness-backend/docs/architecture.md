# Архітектура ІС «Система управління фітнес-клубом»

## 1. Аналіз предметної області

Фітнес-клуб продає **абонементи** різних видів (разове відвідування, пакет відвідувань, місячний,
річний, довільний), фіксує кожне **відвідування** клієнта, складає **розклад занять** у **залах**,
які проводять **тренери** згідно зі своїм **графіком роботи**, приймає **записи** клієнтів на
групові та індивідуальні заняття, отримує **оплати** і **повідомляє** клієнтів про завершення
терміну дії абонемента. Керівництву потрібні **звіти**: активність клієнтів, доходи за місяць/рік,
завантаженість тренерів і залів по днях тижня.

### Актори
| Актор | Можливості |
|---|---|
| Адміністратор | Повне керування: клієнти, тренери, зали, тарифи, абонементи, вхід/вихід, розклад, записи, звіти, налаштування |
| Тренер | Перегляд свого профілю, розкладу, своїх занять і клієнтів; відмітка відвідування заняття |
| Клієнт | Особистий кабінет `/me/*`: профіль, абонементи (онлайн-покупка), відвідування, записи, повідомлення; каталог |
| Система / Планувальник | Щогодинна перевірка термінів абонементів та розсилка повідомлень |

Діаграма варіантів використання: [`use-case.puml`](use-case.puml).
Діаграма класів: [`class-diagram.puml`](class-diagram.puml) (нижче — еквівалент у Mermaid).

### Основні бізнес-правила
* Вік клієнта обчислюється з дати народження (`Client.age`).
* Статус абонемента автоматично стає `expired`, коли минула дата завершення або вичерпано
  відвідування; заморожений абонемент автоматично розморожується після `frozen_until`.
* Заморожування на N днів подовжує `end_date` на N днів; дострокове розморожування повертає
  невикористані дні.
* Вхід у клуб проходить ланцюг перевірок; кожна відмова — 409 з причиною українською.
* Для пакетів і разових відвідувань кожен вхід списує одне відвідування.
* Заняття не можна створити, якщо зал або тренер зайняті, якщо воно виходить за графік роботи
  тренера або місткість більша за місткість залу (409).
* Запис: перевірка вільних місць, дублювання, наявності активного абонемента для групових
  занять; індивідуальне заняття створює оплату на суму `price`.
* Повідомлення: за `notify_days_before` днів (за замовчуванням 3) до завершення та одразу після
  завершення абонемента; повторні повідомлення одного виду для одного абонемента не створюються.

## 2. Архітектура

Багатошаровий (layered / «clean») стиль, залежності спрямовані всередину:

```
HTTP (FastAPI routers)  ──►  services (бізнес-логіка, use cases)  ──►  domain (патерни, правила)
         │                            │                                     │
         ▼                            ▼                                     ▼
   schemas (DTO)            repositories + UnitOfWork  ──►  models (SQLAlchemy ORM)  ──►  SQLite
```

| Шар | Каталог | Відповідальність |
|---|---|---|
| API | `app/api/routers`, `app/api/providers.py`, `app/api/errors.py` | Тонкі контролери, DI-провайдери сервісів, мапінг помилок у `{"detail": "..."}` |
| DTO | `app/schemas` | Валідація вхідних даних і форма відповідей (Pydantic 2) |
| Сервіси | `app/services` | Один сервіс на агрегат: `ClientService`, `MembershipService`, `VisitService`, `SessionService`, `BookingService`, `NotificationService`, `ReportFacade`, … |
| Домен | `app/domain` | Factory/Strategy абонементів, ланцюг перевірок входу, події та спостерігачі, шаблонні звіти, правила розкладу |
| Доступ до даних | `app/repositories` | `BaseRepository[T]` + конкретні репозиторії, `UnitOfWork` |
| Моделі | `app/models` | ORM-сутності (Information Expert-методи: `age`, `days_left`, `booked_count`, `is_working` …) |
| Ядро | `app/core` | Конфігурація (Singleton), БД, JWT/bcrypt, залежності FastAPI, `EventBus` |

Сервіси не залежать від FastAPI: вони кидають доменні винятки (`NotFoundError`, `ConflictError`, …),
які `app/api/errors.py` перетворює на HTTP-відповіді.

## 3. GoF-патерни

| Патерн | Де в коді | Навіщо |
|---|---|---|
| **Repository** (+ **Unit of Work**) | `app/repositories/base.py`, `repositories.py`, `unit_of_work.py` | Сервіси працюють з колекціями доменних об'єктів, не знаючи SQL; одна транзакція на запит |
| **Factory Method** | `app/domain/membership/factory.py` — `MembershipFactory.create`, `register` | Єдине місце створення абонемента будь-якого виду тарифу; нові види додаються реєстрацією творця |
| **Strategy** | `app/domain/membership/policies.py` — `TimeBasedPolicy`, `VisitPackPolicy`, `SingleVisitPolicy`; `app/domain/notifications/channels.py` — `NotificationChannel` | Алгоритми дати завершення / списання відвідувань / залишку днів; канали доставки повідомлень |
| **Chain of Responsibility** | `app/domain/checkin/chain.py` | Правила допуску до клубу як окремі обробники з українськими причинами відмови |
| **Observer** | `app/core/events.py` (`EventBus`), `app/domain/events.py`, `app/domain/notifications/observers.py` | Сервіси публікують події, спостерігачі (повідомлення, аудит) реагують незалежно |
| **Template Method** | `app/domain/reports/base.py` (`BaseReport.generate`), `reports.py` | Однаковий алгоритм для всіх звітів: prepare → collect → aggregate → format |
| **Facade** | `app/services/report_facade.py` | Один простий інтерфейс до підсистеми звітів для роутера та дашборду |
| **Singleton** | `app/core/config.py` (`get_settings`), `app/core/events.py` (`EventBus`) | Одна конфігурація та одна шина подій на процес |
| **Adapter** | `app/domain/notifications/adapters.py` — `EmailAdapter`, `SmsGatewayAdapter` | Пристосовують API «сторонніх» клієнтів (`FakeSmtpClient.send_mail`, `FakeSmsGatewayClient.push`) до інтерфейсу `NotificationChannel` |

### Як патерни працюють разом

**Оформлення абонемента** (`POST /memberships`, `POST /me/memberships`):

```
MembershipsRouter ─► MembershipService.purchase
                       ├─ UnitOfWork.clients/tariffs (Repository)
                       ├─ MembershipFactory.create (Factory Method)
                       │     └─ policy_for(kind) ─► MembershipPolicy.initialize (Strategy)
                       ├─ UnitOfWork.payments.add + commit
                       └─ EventBus.publish(MembershipPurchased)   (Singleton + Observer)
                              ├─ NotificationObserver
                              │     └─ ChannelRegistry.resolve(settings) ─► InAppChannel / EmailAdapter / SmsGatewayAdapter
                              │                                             (Strategy)          (Adapter → FakeSmtpClient / FakeSmsGatewayClient)
                              └─ AuditLogObserver (лог)
```

**Вхід клієнта** (`POST /visits/check-in`): `VisitService` → ланцюг
`ClientExists → HasActiveMembership → MembershipValid → VisitsLeft → NotAlreadyInside`
(Chain of Responsibility) → `membership.policy.consume_visit()` (Strategy) → `Visit` через
репозиторій.

**Перевірка термінів** (планувальник щогодини або `POST /notifications/run-expiry-check`):
`NotificationService.run_expiry_check` → `MembershipService.refresh_statuses` → пошук
абонементів через `MembershipRepository` → для тих, хто ще не отримував повідомлення
відповідного виду, публікуються `MembershipExpiringSoon` / `MembershipExpired` → Observer →
Strategy-канали → Adapter-и.

**Звіти** (`/reports/*`): `ReportsRouter` → `ReportFacade` (Facade) → `ClientActivityReport` /
`IncomeReport` / `TrainerLoadReport` / `HallLoadReport` (Template Method) → репозиторії
(Repository).

**Скасування заняття / запис на заняття**: `SessionService.cancel` та `BookingService.book`
публікують `SessionCancelled` / `BookingCreated`, і ті самі спостерігачі розсилають повідомлення.

Події публікуються **після** коміту бізнес-транзакції, а `NotificationObserver` працює у власній
короткій сесії БД — так повідомлення не створюються для відкочених операцій.

## 4. GRASP

| Принцип | Приклад |
|---|---|
| Information Expert | `Client.age`, `Client.active_membership`, `Trainer.is_working`, `WorkSlot.covers`, `TrainingSession.booked_count/overlaps`, `Membership.days_left` |
| Creator | `MembershipFactory` створює `Membership` (має тариф і клієнта); `BookingService` створює `Booking` і `Payment` |
| Controller | Роутери в `app/api/routers` — тонкі контролери, що лише делегують сервісам |
| Low Coupling | Сервіси не знають про спостерігачів (лише `EventBus`); роутер звітів знає лише `ReportFacade` |
| High Cohesion | Один сервіс на агрегат; `ScheduleValidator` лише перевіряє розклад; `MessageComposer` лише формує тексти |
| Pure Fabrication | `UnitOfWork`, репозиторії, `ChannelRegistry`, `ScheduleValidator`, `MessageComposer` |
| Indirection | `EventBus` між сервісами та спостерігачами; провайдери DI в `app/api/providers.py` |
| Polymorphism | `MembershipPolicy`, `NotificationChannel`, `CheckInHandler`, `BaseReport` |
| Protected Variations | Адаптери ізолюють зовнішні шлюзи; доменні винятки ізолюють сервіси від HTTP; репозиторії — від СУБД |

## 5. SOLID

| Принцип | Реалізація |
|---|---|
| S — Single Responsibility | Окремі класи для валідації розкладу, ланцюга входу, формування текстів, доставки, звітів |
| O — Open/Closed | Новий вид тарифу — `MembershipFactory.register`; новий канал — новий `NotificationChannel`; нове правило входу — новий обробник; новий звіт — підклас `BaseReport` |
| L — Liskov Substitution | Будь-яка `MembershipPolicy` / `NotificationChannel` / `CheckInHandler` взаємозамінні для клієнтського коду |
| I — Interface Segregation | Вузькі інтерфейси: `Observer.handle`, `NotificationChannel.send`, `CheckInHandler.check` |
| D — Dependency Inversion | Сервіси отримують `UnitOfWork`, фабрику, шину подій через конструктор; FastAPI `Depends` збирає граф залежностей (`app/api/providers.py`) |

## 6. Діаграма класів (Mermaid)

```mermaid
classDiagram
    direction LR
    class Client {
      +int id
      +str full_name
      +date birth_date
      +str phone
      +age() int
      +active_membership() Membership
    }
    class Trainer {
      +str full_name
      +str specialization
      +is_working(weekday, start, end) bool
    }
    class WorkSlot {
      +int weekday
      +str start_time
      +str end_time
    }
    class Hall {
      +str name
      +int capacity
    }
    class TariffPlan {
      +str kind
      +int duration_days
      +int visits_limit
      +float price
    }
    class Membership {
      +date start_date
      +date end_date
      +int visits_left
      +str status
      +policy() MembershipPolicy
      +days_left() int
    }
    class Visit {
      +datetime check_in_at
      +datetime check_out_at
    }
    class TrainingSession {
      +str title
      +str kind
      +datetime start_at
      +datetime end_at
      +int capacity
      +booked_count() int
    }
    class Booking {
      +str status
    }
    class Payment {
      +float amount
      +str method
    }
    class Notification {
      +str kind
      +str channel
      +bool is_read
    }
    class User {
      +str email
      +str role
    }

    User --> Client
    User --> Trainer
    Client "1" *-- "*" Membership
    Client "1" *-- "*" Visit
    Client "1" *-- "*" Booking
    Client "1" *-- "*" Payment
    Client "1" *-- "*" Notification
    Membership --> TariffPlan
    Trainer "1" *-- "*" WorkSlot
    Trainer "1" -- "*" TrainingSession
    Hall "1" -- "*" TrainingSession
    TrainingSession "1" -- "*" Booking

    class MembershipFactory {
      +create(client, tariff, start) Membership
    }
    class MembershipPolicy {
      <<abstract>>
      +initialize()
      +can_visit()
      +consume_visit()
      +days_left()
    }
    MembershipPolicy <|-- TimeBasedPolicy
    MembershipPolicy <|-- VisitPackPolicy
    VisitPackPolicy <|-- SingleVisitPolicy
    MembershipFactory ..> Membership : creates
    Membership ..> MembershipPolicy : delegates

    class CheckInHandler {
      <<abstract>>
      +set_next(h)
      +handle(ctx)
    }
    CheckInHandler <|-- ClientExistsHandler
    CheckInHandler <|-- HasActiveMembershipHandler
    CheckInHandler <|-- MembershipValidHandler
    CheckInHandler <|-- VisitsLeftHandler
    CheckInHandler <|-- NotAlreadyInsideHandler

    class EventBus {
      <<singleton>>
      +subscribe(type, observer)
      +publish(event)
    }
    class NotificationObserver
    class AuditLogObserver
    EventBus o-- NotificationObserver
    EventBus o-- AuditLogObserver
    class NotificationChannel {
      <<interface>>
      +send(recipient, subject, message) bool
    }
    NotificationChannel <|.. InAppChannel
    NotificationChannel <|.. EmailAdapter
    NotificationChannel <|.. SmsGatewayAdapter
    EmailAdapter --> FakeSmtpClient
    SmsGatewayAdapter --> FakeSmsGatewayClient
    NotificationObserver --> NotificationChannel

    class BaseReport {
      <<abstract>>
      +generate() template method
      #collect()
      #aggregate()
      #format()
    }
    BaseReport <|-- ClientActivityReport
    BaseReport <|-- IncomeReport
    BaseReport <|-- TrainerLoadReport
    BaseReport <|-- HallLoadReport
    class ReportFacade {
      <<facade>>
      +dashboard()
      +income()
    }
    ReportFacade ..> BaseReport

    class UnitOfWork {
      +commit()
    }
    class BaseRepository~T~ {
      +get(id)
      +list()
      +add(entity)
    }
    UnitOfWork o-- BaseRepository
    MembershipService --> MembershipFactory
    MembershipService --> UnitOfWork
    MembershipService ..> EventBus
    VisitService --> CheckInHandler
    NotificationService ..> EventBus
    BaseReport --> UnitOfWork
```

## 7. Формати даних API

* Дати — `YYYY-MM-DD`; дата-час — ISO 8601 без часового поясу (локальний час клубу), напр.
  `2026-12-08T18:30:00`; час — `HH:MM`.
* Гроші — число (грн, 2 знаки після коми).
* Помилки — `{"detail": "<повідомлення українською>"}` з кодами 400/401/403/404/409/422
  (для 422 додатково поле `errors` зі списком полів).
* Порожні query-параметри (`?trainer_id=`) ігноруються.
