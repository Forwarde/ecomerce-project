# Финальная архитектура проекта AtelierFlow

AtelierFlow — система учёта заказов, индивидуальных мерок клиентов и складских остатков тканей для швейного ателье. Документ фиксирует **итоговую архитектуру** решения: приложение, контейнеризацию, CI/CD, наблюдаемость и PM-автоматизацию.

---

## 1. Архитектурная схема

```
                          ┌───────────────────────────────────────────────┐
                          │                Разработчик / CI                │
                          │   git push → GitHub (Forwarde/ecomerce-project)│
                          └───────────────────────┬───────────────────────┘
                                                  │
                    ┌─────────────────────────────┼─────────────────────────────┐
                    │                             │                             │
             ┌──────▼──────┐              ┌───────▼───────┐             ┌───────▼───────┐
             │   ci.yml    │              │    k6.yml     │             │   dora.yml    │
             │ lint, tests │              │ smoke/load/   │             │ 4 метрики     │
             │ build, Trivy│              │ stress (SLA)  │             │ DORA → reports│
             └─────────────┘              └───────────────┘             └───────────────┘

   ┌────────────────────────────────────────────────────────────────────────────────────┐
   │                     docker-compose.yml (сеть atelierflow-net, bridge)                │
   │                                                                                      │
   │   ┌────────────────────┐        ┌──────────────────┐        ┌───────────────────┐    │
   │   │  atelierflow-web   │◄──probe─│ blackbox-exporter│        │   uptime-kuma     │    │
   │   │  Next.js 14 :3000  │        │      :9115       │        │      :3001        │    │
   │   │  / /login /admin   │        └──────────────────┘        └───────────────────┘    │
   │   │  /api/metrics      │                                                             │
   │   └─────────┬──────────┘        ┌──────────────────┐        ┌───────────────────┐    │
   │             │ scrape            │    cadvisor      │        │   node-exporter   │    │
   │             │                   │      :8080       │        │  :9100 (профиль)  │    │
   │             │                   └────────┬─────────┘        └─────────┬─────────┘    │
   │             ▼                            ▼                            ▼              │
   │        ┌──────────────────────────────────────────────────────────────────┐          │
   │        │                         Prometheus :9090                         │          │
   │        │     scrape: app, cadvisor, blackbox(/ /login /admin), node       │          │
   │        └────────────────────────────────┬─────────────────────────────────┘          │
   │                                         │ datasource (provisioning)                  │
   │                                         ▼                                            │
   │                              ┌─────────────────────┐                                 │
   │                              │   Grafana :3000     │  dashboard «AtelierFlow —       │
   │                              │ (host :3002)        │  Observability Overview» (8 pan)│
   │                              └─────────────────────┘                                 │
   └────────────────────────────────────────────────────────────────────────────────────┘

   ┌──────────────────────────────┐     ┌──────────────────────────────┐
   │  scripts/ (Python, PM/DORA)  │     │  data/pm/*.json (источники)  │
   │  dora_metrics / dashboard_   │────►│  project-overview, flow,     │
   │  data / executive_dashboard  │     │  risks, wsjf, quality        │
   └──────────────┬───────────────┘     └──────────────────────────────┘
                  │
                  ▼
        ┌─────────────────────────────┐
        │ Executive Dashboard         │
        │  Streamlit / CLI (7 блоков) │
        └─────────────────────────────┘
```

---

## 2. Компоненты

### 2.1 Веб-приложение (`ITProjects/`)

* **Next.js 14 (App Router) + TypeScript + Tailwind CSS**.
* Маршруты: `/` (каталог), `/login` (авторизация), `/admin` (панель), `/admin/orders`, `/admin/clients`, `/admin/clients/new`, `/admin/inventory`.
* Защита `/admin` — [`ITProjects/middleware.ts`](../ITProjects/middleware.ts): без cookie `auth-token` → redirect на `/login` (NFR-04).
* Инструментализация — [`ITProjects/app/api/metrics/route.ts`](../ITProjects/app/api/metrics/route.ts) (`METRICS_ENABLED`).
* Данные — синтетические (`ITProjects/data/*.json`), без реальных ПДн.

### 2.2 Контейнеризация

* [`DockerFile`](../DockerFile) — multi-stage (deps → builder → runner), `node:20-alpine`.
* [`docker-compose.yml`](../docker-compose.yml) — app + Uptime Kuma + Prometheus + Grafana + cAdvisor + Blackbox (+ Node Exporter в профиле).
* [`.dockerignore`](../.dockerignore) — исключает `node_modules`, `.next`, `.env` из build-контекста.

### 2.3 CI/CD (`.github/workflows/`)

| Workflow | Триггеры | Что делает |
| :--- | :--- | :--- |
| `ci.yml` | push/PR в `main`, dispatch | `npm ci`, lint, node-тесты, python-скрипт, DORA-тесты, build, Trivy, artifact `.next` |
| `k6.yml` | push/PR в `main`, dispatch | smoke + load (по умолчанию) / stress (по выбору), пороги SLA |
| `dora.yml` | по расписанию / dispatch | расчёт 4 метрик DORA → `reports/` + Actions Summary |
| `pm-assistant.yml` | cron | еженедельный ИИ-ассистент PM |
| `pm_risk_report.yml` | cron | отчёт по рискам |

### 2.4 Наблюдаемость (`monitoring/`)

Prometheus + Grafana + cAdvisor + Blackbox (+ Node Exporter). Детали — в [observability-guide.md](./observability-guide.md).

### 2.5 PM-автоматизация (`scripts/`, `data/pm/`)

* `dora_metrics.py` — честный расчёт DORA (см. [dora-methodology.md](./dora-methodology.md)).
* `dashboard_data.py` — загрузка данных из JSON/CSV и GitHub API.
* `executive_dashboard.py` — интерактивная панель руководителя (Streamlit) и CLI (7 разделов).
* `data/pm/*.json` — структурированные источники (project-overview, flow, risks, wsjf, quality) с полями `source` / `as_of`.

---

## 3. Поток данных DORA

```
GitHub Deployments API ─┐
GitHub Issues (incident)├─► scripts/dora_metrics.py ─► reports/dora-latest.{json,md}
GitHub PR/commits ───────┘                                   │
                                                             ▼
                                     scripts/dashboard_data.py ─► executive_dashboard.py
```

---

## 4. Статус разделов

**Implemented (реализовано и проверено):**
* Веб-приложение Next.js со всеми маршрутами и защитой `/admin`.
* Docker Compose со стеком мониторинга и авто-провижинингом Grafana.
* Честная методика DORA + 15 unit-тестов.
* CI (npm ci, pin Trivy, artifact с hidden-файлами), k6 smoke/load/stress.
* Governance-файлы (CONTRIBUTING, PR/Issue templates, CODEOWNERS).
* Динамический Executive Dashboard без hardcoded-метрик.

**Partially implemented (частично):**
* Метрики приложения — минимальные process/build (без бизнес-метрик).
* Node Exporter — опциональный профиль, ограничен на Windows/Docker Desktop.
* Ветка `main` — правила защиты подготовлены и описаны, но применяются владельцем через настройки GitHub (не подтверждено автоматически).

**Planned (запланировано):**
* Выделение REST API (FastAPI + PostgreSQL) — Release 3.1+.
* Alertmanager и уведомления по SLO/Error Budget.
* Бизнес-метрики (заказы/клиенты/остатки тканей) в Prometheus.

**Not verified (не проверено автоматически):**
* Реальная branch protection в GitHub (требует ручной настройки владельцем).
* Прогоны GitHub Actions для новой ветки (запустятся после push).

---

## 5. Ограничения учебного проекта

* Локальный стек — демонстрационный, без TLS, внешнего хранилища метрик и алертинга.
* DORA-метрики показывают `N/A`, пока не появятся реальные deployment-события и инциденты.
* Токены и пароли — только через переменные окружения и GitHub Secrets.
