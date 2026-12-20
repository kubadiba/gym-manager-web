# Gym Manager Web — Система управління фітнес-клубом «Пульс»

Курсовий проєкт з дисципліни «Документування програмного забезпечення та шаблони проєктування» (варіант 14, Кудиба Діана, ІР-44).

## Структура репозиторію

- `fitness-backend/` — серверна частина (Python 3.12, FastAPI, SQLAlchemy 2, SQLite, Pydantic, JWT). Деталі: [`fitness-backend/README.md`](./fitness-backend/README.md).
- `fitness-frontend/` — клієнтська частина (React 19, TypeScript, TanStack Query, React Router). Деталі: [`fitness-frontend/README.md`](./fitness-frontend/README.md).

## Швидкий запуск

Потрібні Python 3.12 і Node.js.

### 1. Серверна частина
```powershell
cd fitness-backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m app.seed
python -m uvicorn app.main:app --reload
```
API: `http://127.0.0.1:8000`, Swagger UI: `http://127.0.0.1:8000/docs`.

### 2. Клієнтська частина (в окремому терміналі)
```powershell
cd fitness-frontend
npm install
npm run dev
```
Локальна адреса Vite: `http://localhost:5173`.

### 3. Тести серверної частини
У `fitness-backend` з активованим `.venv`:
```powershell
python -m pytest
```